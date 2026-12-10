/**
 * @module memory-graph
 * @description Hand-built Memory Graph rendered with vis-network in the Edit tab's
 * timeline canvas (`#se-timeline-canvas`), third view next to Timeline and Locations.
 *
 * It renders ONLY `state.memoryGraph` (memory-graph-model.js). Story entries, locations
 * and acts are mirrored in as nodes automatically (story sync), but every relationship is
 * drawn by the user: right-click menus, Shift+drag / "Link from here", the edge popover,
 * the inline node editor and the category dialog live in their own memory-graph-* modules.
 *
 * Ephemeral by design: the vis instance, camera, category filters and open sub-UIs are
 * dropped by `destroyMemoryGraph()` (view switch, Act Map close, editor close, Clear All).
 * The graph itself — nodes, links, categories, positions — is per-character user data in
 * `state.memoryGraph`, saved by memory-graph-store.js; Clear All does not erase it.
 */

import { state } from '../core/state.js';
import { TEMPLATES } from '../core/constants.js';
import { loadTemplate } from '../core/template-loader.js';
import { getNode } from './memory-graph-model.js';
import { syncStoryNodes } from './memory-graph-sync.js';
import { toVisItems, buildNetworkOptions, UNCATEGORIZED } from './memory-graph-style.js';
import { loadVisNetwork } from './vis-loader.js';
import { saveGraphQuietly, setGraphRefresher } from './memory-graph-edits.js';
import { startSession, endSession, getSession, preloadMgTemplates, htmlToElement } from './memory-graph-session.js';
import { initLayout, teardownLayout, placeItems, settleNodes, explode, setPhysics, schedulePositionSave } from './memory-graph-layout.js';
import { bindMemoryGraphToolbar, renderCategoryPills, setStats, setPhysicsIndicator, getHiddenCategories, resetToolbarState } from './memory-graph-toolbar.js';
import { bindLinkGestures, unbindLinkGestures, handleLinkClick, drawLinkPreview, cancelLink } from './memory-graph-link.js';
import { openGraphContextMenu, createNodeAndEdit } from './memory-graph-context-menu.js';
import { closeMenu } from './memory-graph-menu.js';
import { openNodeEditor, flushNodeEditor, repositionNodeEditor } from './memory-graph-editor.js';
import { openEdgePopover, closeEdgePopover, repositionEdgePopover } from './memory-graph-edge-popover.js';
import { closeCategoryDialog } from './memory-graph-category-dialog.js';
import { linkNodes, currentStoryItems } from './memory-graph-commands.js';
import { confirmAndResetGraph } from './memory-graph-reset.js';

/** @typedef {'loading'|'empty'|'filtered'|'error'|null} MgMessage */

/** @type {{ root: HTMLElement, canvas: HTMLElement, stage: HTMLElement, host: HTMLElement, net: any, nodes: any, edges: any } | null} */
let _g = null;
/** Bumped on every mount/destroy so a stale async render can bail out. */
let _token = 0;

/** @returns {boolean} True while the graph shell is in the DOM. */
export function isMemoryGraphMounted() {
    return !!_g?.root?.isConnected;
}

/**
 * Render (first call) or refresh (later calls) the Memory Graph in the given canvas.
 * Safe to call repeatedly — it is the timeline renderer hook for buildMinimapOverlay.
 * @param {any} $canvas - jQuery-wrapped #se-timeline-canvas
 */
export async function renderMemoryGraph($canvas) {
    const canvas = $canvas?.[0];
    if (!canvas) return;
    // Callers like undo/merge refresh the minimap even while the Act Map is closed;
    // never mount vis into a hidden panel (it would run physics off-screen).
    if (!canvas.closest('#se-minimap-overlay.open')) return;
    if (_g && canvas.contains(_g.root)) {
        if (_g.net) refreshMemoryGraph();
        return; // mount still in progress (or failed) → nothing to refresh yet
    }
    destroyMemoryGraph();
    const token = ++_token;
    let shellHtml;
    try {
        [shellHtml] = await Promise.all([loadTemplate(TEMPLATES.MEMORY_GRAPH), preloadMgTemplates()]);
    } catch (err) {
        console.warn('[Summary Editor] Memory Graph templates failed to load', err);
        return;
    }
    if (token !== _token) return;

    canvas.replaceChildren();
    canvas.style.width = canvas.style.height = ''; // drop sizes left by the bubbles/timeline views
    _setGraphMode(canvas, true);
    const root = htmlToElement(shellHtml);
    canvas.appendChild(root);
    _g = {
        root, canvas,
        stage: /** @type {HTMLElement} */ (root.querySelector('#se-mg-stage')),
        host:  /** @type {HTMLElement} */ (root.querySelector('#se-mg-host')),
        net: null, nodes: null, edges: null,
    };
    _setMessage('loading');

    const visNs = await loadVisNetwork();
    if (token !== _token) return;
    if (!visNs) { _setMessage('error'); return; }
    _createNetwork(visNs);
}

/** Re-sync the story, then patch the vis DataSets in place (on-screen positions kept). */
export function refreshMemoryGraph() {
    if (!_g?.net) return;
    _syncStory();
    const { items, modelById } = _computeItems();
    const existing = new Set(_g.nodes.getIds());
    const fresh = placeItems(items.nodes.filter(n => !existing.has(n.id)), modelById);
    const keep = new Set(items.nodes.map(n => n.id));
    const stale = _g.nodes.getIds().filter(id => !keep.has(id));
    if (stale.length) _g.nodes.remove(stale);
    _g.nodes.update([...items.nodes.filter(n => existing.has(n.id)), ...fresh.items]);
    _syncDataSet(_g.edges, items.edges);
    _updateChrome(items.nodes.length);
    settleNodes(fresh.unplaced);
}

/** Tear down the vis instance, sub-UIs and the shell (UI state is ephemeral). */
export function destroyMemoryGraph() {
    _token++;
    if (getSession()) {
        closeMenu();
        closeCategoryDialog();
        closeEdgePopover(true);
        flushNodeEditor();
        cancelLink();
        teardownLayout();
        unbindLinkGestures();
    }
    setGraphRefresher(null);
    resetToolbarState();
    endSession();
    if (_g?.net) _g.net.destroy();
    if (_g) {
        _g.root.remove();
        _setGraphMode(_g.canvas, false);
    }
    _g = null;
}

/** Zoom around the view centre (sidebar +/- buttons). @param {number} factor */
export function zoomMemoryGraph(factor) {
    if (!_g?.net) return;
    const scale = Math.min(Math.max(_g.net.getScale() * factor, 0.05), 6);
    _g.net.moveTo({ scale, animation: { duration: 220, easingFunction: 'easeOutQuad' } });
}

/** Animate the camera to show every visible node. */
export function fitMemoryGraph() {
    if (_g?.net && _g.nodes.length) _g.net.fit({ animation: { duration: 650, easingFunction: 'easeInOutQuad' } });
}

// ─── Internals ───────────────────────────────────────────────────────────────

function _createNetwork(visNs) {
    _syncStory();
    const { items, modelById } = _computeItems();
    const placed = placeItems(items.nodes, modelById);
    const nodes = new visNs.DataSet(placed.items);
    const edges = new visNs.DataSet(items.edges);
    const net = new visNs.Network(_g.host, { nodes, edges }, buildNetworkOptions());
    Object.assign(_g, { net, nodes, edges });
    startSession(_g);
    setGraphRefresher(refreshMemoryGraph);
    initLayout(on => setPhysicsIndicator(_g?.root, on));
    _bindNetworkEvents(net);
    bindLinkGestures(_onLink);
    bindMemoryGraphToolbar(_g.root, {
        fit: fitMemoryGraph,
        explode: () => { explode(); net.once('stabilized', fitMemoryGraph); },
        setPhysics: on => { setPhysics(on); setPhysicsIndicator(_g?.root, on); },
        focusSearch: _focusSearch,
        onVisibilityChange: refreshMemoryGraph,
        reset: () => { confirmAndResetGraph(); },
    });
    _updateChrome(items.nodes.length);

    if (placed.unplaced.length === placed.items.length && placed.items.length) {
        settleNodes(placed.unplaced); // first open: the full burst from the centre
        net.once('stabilized', fitMemoryGraph);
    } else {
        settleNodes(placed.unplaced);
        if (placed.items.length) net.fit({ animation: false });
    }
}

function _bindNetworkEvents(net) {
    net.on('oncontext', (p) => {
        p.event?.preventDefault?.();
        cancelLink();
        openGraphContextMenu(p.pointer.DOM, fitMemoryGraph);
    });
    net.on('doubleClick', (p) => {
        if (p.nodes?.length) openNodeEditor(String(p.nodes[0]));
        else if (p.edges?.length) openEdgePopover(String(p.edges[0]), 'edit');
        else createNodeAndEdit(p.pointer.canvas);
    });
    net.on('click', p => handleLinkClick(p.nodes?.length ? String(p.nodes[0]) : undefined));
    net.on('dragStart', closeMenu);
    net.on('zoom', closeMenu);
    net.on('dragEnd', (p) => { if (p.nodes?.length) schedulePositionSave(); });
    net.on('stabilized', schedulePositionSave);
    net.on('afterDrawing', (ctx) => {
        repositionNodeEditor();
        repositionEdgePopover();
        drawLinkPreview(ctx);
    });
    _g.host.addEventListener('contextmenu', e => e.preventDefault());
}

/** A drawn link: create it and ask for the relationship (an existing one opens for editing). */
function _onLink(from, to) {
    if (from === to) return; // self-loops are impossible (the link gestures never send one)
    const edge = linkNodes(from, to);
    if (edge) { openEdgePopover(edge.id, 'new'); return; }
    const existing = state.memoryGraph.edges.find(e => e.from === from && e.to === to);
    if (existing) openEdgePopover(existing.id, 'edit');
}

/** Mirror the story's entries / locations / acts into the graph (quiet, no undo). */
function _syncStory() {
    saveGraphQuietly(syncStoryNodes(state.memoryGraph, currentStoryItems()));
}

/** Graph view on/off: the bottom strip becomes the stage and takes the whole overlay. */
function _setGraphMode(canvas, on) {
    canvas.closest('.se-minimap-bottom')?.classList.toggle('se-mg-mode', on);
    canvas.closest('#se-minimap-overlay')?.classList.toggle('se-mg-overlay', on);
}

function _computeItems() {
    const graph = state.memoryGraph;
    const actColors = new Map([...state.acts.values()].map(a => [String(a.id), a.color?.bg || '']));
    const items = toVisItems(graph, getHiddenCategories(), actColors);
    return { items, modelById: new Map(graph.nodes.map(n => [n.id, n])) };
}

function _syncDataSet(ds, items) {
    const keep  = new Set(items.map(i => i.id));
    const stale = ds.getIds().filter(id => !keep.has(id));
    if (stale.length) ds.remove(stale);
    ds.update(items);
}

function _updateChrome(shownCount) {
    const graph = state.memoryGraph;
    renderCategoryPills(_g.root);
    setStats(_g.root, graph, shownCount);
    /** @type {MgMessage} */
    let message = null;
    if (!graph.nodes.length) message = 'empty';
    else if (!shownCount) message = 'filtered';
    _setMessage(message);
}

/** Fly to the best label (then text) match; reveals its category if it was hidden. @returns {boolean} */
function _focusSearch(query) {
    const q = query.trim().toLowerCase();
    if (!q || !_g?.net) return false;
    const nodes = state.memoryGraph.nodes;
    const hit = nodes.find(n => n.label.toLowerCase() === q)
        ?? nodes.find(n => n.label.toLowerCase().includes(q))
        ?? nodes.find(n => n.text.toLowerCase().includes(q));
    if (!hit) return false;
    const hidden = getHiddenCategories();
    if (hidden.delete(hit.categoryId ?? UNCATEGORIZED)) refreshMemoryGraph();
    if (!getNode(state.memoryGraph, hit.id) || !_g.nodes.get(hit.id)) return false;
    _g.net.selectNodes([hit.id]);
    _g.net.focus(hit.id, { scale: 1.4, animation: { duration: 600, easingFunction: 'easeInOutQuad' } });
    return true;
}

/** @param {MgMessage} kind */
function _setMessage(kind) {
    const el = /** @type {HTMLElement} */ (_g?.root.querySelector('#se-mg-message'));
    if (!el) return;
    el.hidden = !kind;
    el.dataset.state = kind ?? '';
}
