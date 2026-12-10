/**
 * @module memory-graph
 * @description Editable, directed Memory Graph rendered with vis-network in the
 * Edit tab's timeline canvas (`#se-timeline-canvas`). Third view next to the
 * Timeline and Location Bubbles views.
 *
 * Data comes from memory-graph-data.js (pure), styling from memory-graph-style.js,
 * double-click editing from memory-graph-editor.js + memory-graph-edits.js.
 *
 * Ephemeral by design: filters, positions and the vis instance live only in this
 * module and are dropped by `destroyMemoryGraph()` (view switch, panel close, Clear All).
 */

import { state } from '../core/state.js';
import { TEMPLATES } from '../core/constants.js';
import { loadTemplate } from '../core/template-loader.js';
import { buildMemoryGraphData, filterMemoryGraph } from './memory-graph-data.js';
import { toVisItems, buildNetworkOptions } from './memory-graph-style.js';
import { loadVisNetwork } from './vis-loader.js';
import { openNodeEditor, closeNodeEditor, repositionNodeEditor } from './memory-graph-editor.js';
import { bindMemoryGraphToolbar } from './memory-graph-toolbar.js';
import { applyMemoryGraphEdit } from './memory-graph-edits.js';

/** @typedef {'loading'|'empty'|'filtered'|'error'|null} MgMessage */

const DEFAULT_FILTERS = Object.freeze({ location: true, act: true, entry: false });
const SPAWN_RADIUS = 24;

/**
 * Live instance. `net`/`nodes`/`edges` stay null while vis is loading.
 * @type {{ root: Element, host: Element, canvas: Element, net: any, nodes: any, edges: any, semantic: Map<string, any> } | null}
 */
let _g = null;
let _filters = { ...DEFAULT_FILTERS };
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
    let tmpl;
    try {
        tmpl = await loadTemplate(TEMPLATES.MEMORY_GRAPH);
    } catch (err) {
        console.warn('[Summary Editor] Memory Graph template failed to load', err);
        return;
    }
    if (token !== _token) return;

    canvas.replaceChildren();
    canvas.style.width = canvas.style.height = ''; // drop sizes left by the bubbles/timeline views
    canvas.closest('.se-minimap-bottom')?.classList.add('se-mg-mode');
    const shell = document.createElement('div');
    shell.innerHTML = tmpl.trim();
    const root = shell.firstElementChild;
    canvas.appendChild(root);
    _g = { root, canvas, host: root.querySelector('#se-mg-host'), net: null, nodes: null, edges: null, semantic: new Map() };
    _setMessage('loading');

    const visNs = await loadVisNetwork();
    if (token !== _token) return;
    if (!visNs) { _setMessage('error'); return; }
    _createNetwork(visNs);
}

/**
 * Re-read state and patch the vis DataSets in place (positions of surviving nodes kept).
 * @param {Object<string, string>} [carry] - newNodeId → oldNodeId: spawn the new node where the old one was.
 */
export function refreshMemoryGraph(carry = {}) {
    if (!_g?.net) return;
    const { items, stats, message } = _computeItems();
    _syncDataSet(_g.nodes, _placeNewNodes(items.nodes, carry));
    _syncDataSet(_g.edges, items.edges);
    _setStatus(stats);
    _setMessage(message);
}

/** Tear down the vis instance and the shell; resets filters (UI state is ephemeral). */
export function destroyMemoryGraph() {
    _token++;
    closeNodeEditor();
    if (_g?.net) _g.net.destroy();
    if (_g) {
        _g.root.remove();
        _g.canvas.closest('.se-minimap-bottom')?.classList.remove('se-mg-mode');
    }
    _g = null;
    _filters = { ...DEFAULT_FILTERS };
}

/** Zoom around the view centre (sidebar +/- buttons). @param {number} factor */
export function zoomMemoryGraph(factor) {
    if (!_g?.net) return;
    const scale = Math.min(Math.max(_g.net.getScale() * factor, 0.05), 6);
    _g.net.moveTo({ scale, animation: { duration: 220, easingFunction: 'easeOutQuad' } });
}

/** Animate the camera to show every node. */
export function fitMemoryGraph() {
    _g?.net?.fit({ animation: { duration: 650, easingFunction: 'easeInOutQuad' } });
}

// ─── Internals ───────────────────────────────────────────────────────────────

function _createNetwork(visNs) {
    const { items, stats, message } = _computeItems();
    const nodes = new visNs.DataSet(items.nodes.map(n => ({ ...n, ..._spawnAtCentre() })));
    const edges = new visNs.DataSet(items.edges);
    const net = new visNs.Network(_g.host, { nodes, edges }, buildNetworkOptions());
    Object.assign(_g, { net, nodes, edges });

    net.on('doubleClick', params => { if (params.nodes?.length) _openEditor(params.nodes[0]); });
    net.on('afterDrawing', repositionNodeEditor);
    net.once('stabilized', fitMemoryGraph);

    bindMemoryGraphToolbar(_g.root, {
        getFilters:   () => ({ ..._filters }),
        setFilter:    (kind, on) => { _filters = { ..._filters, [kind]: on }; refreshMemoryGraph(); },
        fit:          fitMemoryGraph,
        explode:      _explode,
        setPhysics:   on => net.setOptions({ physics: { enabled: on } }),
        focusSearch:  _focusSearch,
    });
    _setStatus(stats);
    _setMessage(message);
}

function _computeItems() {
    const full  = buildMemoryGraphData({ entries: state.entries.values(), acts: state.acts.values(), causality: state.causality });
    const shown = filterMemoryGraph(full, _filters);
    _g.semantic = new Map(shown.nodes.map(n => [n.id, n]));
    /** @type {MgMessage} */
    let message = null;
    if (shown.nodes.length === 0) message = Object.values(_filters).some(Boolean) ? 'empty' : 'filtered';
    return { items: toVisItems(shown), stats: full.stats, message };
}

function _syncDataSet(ds, items) {
    const keep  = new Set(items.map(i => i.id));
    const stale = ds.getIds().filter(id => !keep.has(id));
    if (stale.length) ds.remove(stale);
    ds.update(items);
}

/** New nodes spawn at their carried-over position, else bunched at the centre. */
function _placeNewNodes(nodes, carry) {
    const existing = new Set(_g.nodes.getIds());
    const sources  = Object.values(carry).filter(id => existing.has(id));
    const known    = sources.length ? _g.net.getPositions(sources) : {};
    return nodes.map(n => {
        if (existing.has(n.id)) return n;
        const from = known[carry[n.id]];
        return { ...n, ...(from ? { x: from.x, y: from.y } : _spawnAtCentre()) };
    });
}

function _spawnAtCentre() {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * SPAWN_RADIUS;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}

/** Pull every node back to the centre and let physics blow them apart again. */
function _explode() {
    if (!_g?.net) return;
    for (const id of _g.nodes.getIds()) {
        const p = _spawnAtCentre();
        _g.net.moveNode(id, p.x, p.y);
    }
    _g.net.setOptions({ physics: { enabled: true } });
    _g.net.moveTo({ position: { x: 0, y: 0 }, scale: 1, animation: false });
    _g.net.startSimulation();
    _g.net.once('stabilized', fitMemoryGraph);
}

/** @returns {boolean} Whether a node matched. */
function _focusSearch(query) {
    const q = query.trim().toLowerCase();
    if (!q || !_g?.net) return false;
    const nodes = [..._g.semantic.values()];
    const hit = nodes.find(n => n.label.toLowerCase() === q) ?? nodes.find(n => n.label.toLowerCase().includes(q));
    if (!hit) return false;
    _g.net.selectNodes([hit.id]);
    _g.net.focus(hit.id, { scale: 1.4, animation: { duration: 600, easingFunction: 'easeInOutQuad' } });
    return true;
}

function _openEditor(nodeId) {
    const node = _g?.semantic.get(nodeId);
    if (!node) return;
    const initialText = node.kind === 'entry' ? String(state.entries.get(node.ref)?.content ?? '') : node.label;
    openNodeEditor({
        net: _g.net, host: _g.host, node, initialText,
        onSave: text => applyMemoryGraphEdit(node, text, refreshMemoryGraph),
    });
}

function _setStatus(stats) {
    const el = _g?.root.querySelector('#se-mg-status');
    if (!el) return;
    el.textContent = `${stats.locations} locations · ${stats.acts} acts · ${stats.transitions} moves · ${stats.causalLinks} causal`;
}

/** @param {MgMessage} kind */
function _setMessage(kind) {
    const el = _g?.root.querySelector('#se-mg-message');
    if (!el) return;
    el.hidden = !kind;
    el.dataset.state = kind ?? '';
}
