/**
 * @module memory-graph-edge-popover
 * @description Floating popover above a link's midpoint, opened right after a link is
 * drawn (mode "new") or from the link's "Edit label…" menu item (mode "edit").
 *
 * - Relationship label input (optional). Enter / Done saves it; Esc / Skip (Cancel) leaves it.
 * - "＋ Add a context node" creates a node above the midpoint that points at both ends
 *   ("about"), using the category picked next to it ("New category…" opens the dialog),
 *   then opens it in the node editor.
 * - Clicking elsewhere on the graph counts as Done.
 * In "new" mode the label / context node fold into the link's own undo step.
 *
 * Markup: templates/partials/arcs/memory-graph-edge-popover.html
 */

import { state } from '../core/state.js';
import { fillTemplate } from '../core/template-loader.js';
import { escHtml, escAttr } from '../core/utils.js';
import { getNode } from './memory-graph-model.js';
import { labelEdge, addContextNode } from './memory-graph-commands.js';
import { openCategoryDialog } from './memory-graph-category-dialog.js';
import { openNodeEditor } from './memory-graph-editor.js';
import { getSession, tpl, htmlToElement, pushEscape, placeInStage } from './memory-graph-session.js';

const NEW_CAT = '__new__';
const DEFAULT_CONTEXT_CATEGORY = 'event';
const CONTEXT_NODE_LIFT = 90;
const GAP_ABOVE_EDGE = 14;

/** @type {{ el: HTMLElement, edgeId: string, finish: (how: 'done'|'skip') => void, paused: boolean } | null} */
let _pop = null;
/** Ephemeral: last category used for a context node. */
let _lastContextCat = DEFAULT_CONTEXT_CATEGORY;

/** @returns {string|null} id of the edge the popover is open for */
export const edgePopoverEdgeId = () => _pop?.edgeId ?? null;

/**
 * @param {string} edgeId
 * @param {'new'|'edit'} [mode]
 */
export function openEdgePopover(edgeId, mode = 'new') {
    _pop?.finish('done');
    const s = getSession();
    const edge = state.memoryGraph.edges.find(e => e.id === edgeId);
    if (!s || !edge) return;
    const from = getNode(state.memoryGraph, edge.from);
    const to = getNode(state.memoryGraph, edge.to);
    const color = state.memoryGraph.categories.find(c => c.id === from?.categoryId)?.color ?? '#a6e22e';
    const el = htmlToElement(fillTemplate(tpl('MEMORY_GRAPH_EDGE_POPOVER'), {
        color: escAttr(color),
        from: escHtml(from?.label || '(unnamed)'),
        to: escHtml(to?.label || '(unnamed)'),
        skip: mode === 'new' ? 'Skip' : 'Cancel',
    }));
    s.stage.appendChild(el);
    const input = /** @type {HTMLInputElement} */ (el.querySelector('.se-mg-pop-label'));
    const select = /** @type {HTMLSelectElement} */ (el.querySelector('.se-mg-pop-cat'));
    input.value = edge.label;
    _fillCategorySelect(select, _lastContextCat);
    const amend = mode === 'new';

    let popEsc = () => {};
    const finish = (how) => {
        if (_pop?.finish !== finish) return;
        _pop = null;
        popEsc();
        s.stage.removeEventListener('pointerdown', onStageDown, true);
        el.remove();
        if (how === 'done') labelEdge(edgeId, input.value, { amend });
    };
    const onStageDown = (e) => {
        if (!el.contains(e.target) && !_pop?.paused && !e.target.closest('.se-mg-dialog')) finish('done');
    };
    _pop = { el, edgeId, finish, paused: false };
    popEsc = pushEscape(() => finish('skip'));
    s.stage.addEventListener('pointerdown', onStageDown, true);

    el.addEventListener('click', e => {
        const act = /** @type {HTMLElement} */ (e.target).closest('[data-mg-pop]')?.getAttribute('data-mg-pop');
        if (act === 'done' || act === 'skip') finish(act);
    });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); finish('done'); } });
    select.addEventListener('change', () => _onCategoryChange(select));
    el.querySelector('.se-mg-pop-add').addEventListener('click', () => _addContext(edgeId, input, select, amend, finish));
    el.addEventListener('pointerdown', e => e.stopPropagation());
    el.addEventListener('contextmenu', e => e.stopPropagation());

    repositionEdgePopover();
    input.focus();
    input.select();
}

/** Close the popover; `save` true keeps the typed label. */
export function closeEdgePopover(save = false) {
    _pop?.finish(save ? 'done' : 'skip');
}

/** Keep the popover centred above the link's midpoint. */
export function repositionEdgePopover() {
    const s = getSession();
    if (!_pop || !s) return;
    const mid = _edgeMidpoint(_pop.edgeId);
    if (!mid) { closeEdgePopover(false); return; }
    const dom = s.net.canvasToDOM(mid);
    const { el } = _pop;
    let top = dom.y - el.offsetHeight - GAP_ABOVE_EDGE;
    if (top < 4) top = dom.y + GAP_ABOVE_EDGE;
    placeInStage(el, dom.x - el.offsetWidth / 2, top);
}

/** Canvas midpoint between the edge's two nodes (null when one is hidden / gone). */
function _edgeMidpoint(edgeId) {
    const s = getSession();
    const edge = state.memoryGraph.edges.find(e => e.id === edgeId);
    if (!edge || !s) return null;
    const pos = s.net.getPositions([edge.from, edge.to]);
    const a = pos[edge.from];
    const b = pos[edge.to];
    return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;
}

function _fillCategorySelect(select, currentId) {
    select.replaceChildren(new Option('— no category —', ''));
    for (const c of state.memoryGraph.categories) select.add(new Option(c.name, c.id));
    select.add(new Option('＋ New category…', NEW_CAT));
    select.value = state.memoryGraph.categories.some(c => c.id === currentId) ? currentId : '';
}

function _onCategoryChange(select) {
    if (select.value !== NEW_CAT) { _lastContextCat = select.value; return; }
    const pop = _pop;
    if (!pop) return;
    pop.paused = true;
    openCategoryDialog(created => {
        pop.paused = false;
        if (created) _lastContextCat = created.id;
        if (_pop === pop) _fillCategorySelect(select, _lastContextCat);
    });
}

function _addContext(edgeId, input, select, amend, finish) {
    const mid = _edgeMidpoint(edgeId);
    if (!mid) return;
    const categoryId = select.value && select.value !== NEW_CAT ? select.value : null;
    labelEdge(edgeId, input.value, { amend });
    finish('skip'); // label already saved above
    const id = addContextNode(edgeId, categoryId, { x: mid.x, y: mid.y - CONTEXT_NODE_LIFT }, { amend });
    if (id) openNodeEditor(id);
}
