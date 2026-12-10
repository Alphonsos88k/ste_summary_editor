/**
 * @module memory-graph-toolbar
 * @description Memory Graph toolbar (templates/partials/arcs/memory-graph.html):
 * category visibility pills (max 5 visible, the rest behind a "⋯ +N" overflow menu),
 * find-node search, stats, the Fit / Explode / Physics segmented control and, behind its own
 * divider, the red Reset button (memory-graph-reset.js).
 *
 * Pills toggle a category's nodes (plus an "Uncategorized" pill). Picking a category in
 * the overflow menu moves it to the front (most-recently-used order). Right-click a pill
 * for "Show only this / Show all / Delete category".
 * Hidden set and MRU order are module-level and ephemeral (reset on every mount);
 * the Entry category starts hidden so long stories don't flood the canvas.
 */

import { state } from '../core/state.js';
import { fillTemplate } from '../core/template-loader.js';
import { escHtml, escAttr } from '../core/utils.js';
import { UNCATEGORIZED, MG_COLORS } from './memory-graph-style.js';
import { openMenu } from './memory-graph-menu.js';
import { openCategoryDialog } from './memory-graph-category-dialog.js';
import { removeCategory } from './memory-graph-commands.js';
import { getSession, tpl, htmlToElement } from './memory-graph-session.js';

const MAX_PILLS = 5;
const HIDDEN_BY_DEFAULT = ['entry'];

/** @type {Set<string>} */
let _hidden = new Set(HIDDEN_BY_DEFAULT);
/** @type {string[]} category ids, most recently picked first */
let _mru = [];
/** @type {() => void} */
let _onChange = () => {};

/** @returns {Set<string>} categories (or UNCATEGORIZED) whose nodes are hidden */
export const getHiddenCategories = () => _hidden;

/** Back to defaults (Entry hidden, no MRU) — called on destroy; UI state is ephemeral. */
export function resetToolbarState() {
    _hidden = new Set(HIDDEN_BY_DEFAULT);
    _mru = [];
    _onChange = () => {};
}

/**
 * Wire the toolbar for a fresh mount.
 * @param {HTMLElement} root
 * @param {{ fit: () => void, explode: () => void, setPhysics: (on: boolean) => void,
 *           focusSearch: (q: string) => boolean, onVisibilityChange: () => void, reset: () => void }} api
 */
export function bindMemoryGraphToolbar(root, api) {
    _onChange = api.onVisibilityChange;
    const physicsBtn = root.querySelector('[data-mg-action="physics"]');
    const actions = {
        fit:     () => api.fit(),
        explode: () => api.explode(),
        physics: () => api.setPhysics(physicsBtn.getAttribute('aria-pressed') !== 'true'),
        reset:   () => api.reset(),
        more:    () => _openOverflow(root),
    };
    const toolbar = root.querySelector('.se-mg-toolbar');
    toolbar.addEventListener('click', (e) => {
        const t = /** @type {HTMLElement} */ (e.target);
        const pill = /** @type {HTMLElement} */ (t.closest('[data-mg-cat]'));
        if (pill) { _toggle(pill.dataset.mgCat); return; }
        const btn = /** @type {HTMLElement} */ (t.closest('[data-mg-action]'));
        if (btn) actions[btn.dataset.mgAction]?.();
    });
    toolbar.addEventListener('contextmenu', (e) => {
        const pill = /** @type {HTMLElement} */ (/** @type {HTMLElement} */ (e.target).closest('[data-mg-cat]'));
        if (!pill) return;
        e.preventDefault();
        _openPillMenu(pill);
    });
    _bindSearch(root.querySelector('#se-mg-search'), api.focusSearch);
}

/** Show the Physics toggle state. */
export function setPhysicsIndicator(root, on) {
    const btn = root?.querySelector('[data-mg-action="physics"]');
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('se-mg-on', on);
}

/** Rebuild the pills (counts, new categories) from the current graph. */
export function renderCategoryPills(root) {
    const box = root?.querySelector('#se-mg-pills');
    if (!box) return;
    const all = _orderedCategories();
    const counts = _countByCategory();
    box.replaceChildren(...all.slice(0, MAX_PILLS).map(c => _pill(c, counts.get(c.id) ?? 0)));
    const more = root.querySelector('#se-mg-more');
    const extra = all.length - MAX_PILLS;
    /** @type {HTMLElement} */ (more).hidden = extra <= 0;
    more.querySelector('.se-mg-more-count').textContent = extra > 0 ? `+${extra}` : '';
    more.classList.toggle('se-mg-has-hidden', all.slice(MAX_PILLS).some(c => _hidden.has(c.id)));
}

/** Stats line: "12 nodes · 7 linked · 9 links". */
export function setStats(root, graph, shownCount) {
    const el = root?.querySelector('#se-mg-status');
    if (!el) return;
    const linked = new Set(graph.edges.flatMap(e => [e.from, e.to])).size;
    const hidden = graph.nodes.length - shownCount;
    const hiddenPart = hidden > 0 ? ` · ${hidden} hidden` : '';
    el.textContent = `${graph.nodes.length} nodes · ${linked} linked · ${graph.edges.length} links${hiddenPart}`;
}

// ─── Internals ───────────────────────────────────────────────────────────────

/** Categories + the Uncategorized pseudo-category, MRU first. */
function _orderedCategories() {
    const cats = [...state.memoryGraph.categories, { id: UNCATEGORIZED, name: 'Uncategorized', color: MG_COLORS.muted, builtin: true }];
    const byId = new Map(cats.map(c => [c.id, c]));
    _mru = _mru.filter(id => byId.has(id));
    const front = _mru.map(id => byId.get(id));
    return [...front, ...cats.filter(c => !_mru.includes(c.id))];
}

function _countByCategory() {
    const counts = new Map();
    for (const n of state.memoryGraph.nodes) {
        const id = n.categoryId ?? UNCATEGORIZED;
        counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
}

function _pill(cat, count) {
    const on = !_hidden.has(cat.id);
    return htmlToElement(fillTemplate(tpl('MEMORY_GRAPH_PILL'), {
        id: escAttr(cat.id),
        cls: on ? 'se-mg-on' : '',
        color: escAttr(cat.color),
        name: escHtml(cat.name),
        count: String(count),
        pressed: String(on),
        title: escAttr(`${on ? 'Hide' : 'Show'} ${cat.name} nodes (${count}) · right-click for more`),
    }));
}

function _toggle(id) {
    if (_hidden.has(id)) _hidden.delete(id);
    else _hidden.add(id);
    _onChange();
}

function _bringToFront(id) {
    _mru = [id, ..._mru.filter(x => x !== id)];
    _onChange();
}

/** Stage coords just under a toolbar element. */
function _below(el) {
    const s = getSession();
    const r = el.getBoundingClientRect();
    const sr = s.stage.getBoundingClientRect();
    return { x: r.left - sr.left, y: r.bottom - sr.top + 4 };
}

function _openOverflow(root) {
    const counts = _countByCategory();
    const items = _orderedCategories().map((c, i) => ({
        label: c.name, color: c.color, checked: !_hidden.has(c.id), hint: String(counts.get(c.id) ?? 0),
        title: i < MAX_PILLS ? 'Already in the toolbar' : 'Bring to the front of the toolbar',
        run: () => _bringToFront(c.id),
    }));
    openMenu(_below(root.querySelector('#se-mg-more')), [
        { heading: 'Categories — pick to bring to front' }, ...items,
        { separator: true },
        { label: 'Show all', run: () => { _hidden.clear(); _onChange(); } },
        { label: '＋ New category…', run: () => openCategoryDialog(cat => { if (cat) _bringToFront(cat.id); }) },
    ]);
}

function _openPillMenu(pill) {
    const id = pill.dataset.mgCat;
    const cat = state.memoryGraph.categories.find(c => c.id === id);
    /** @type {any[]} */
    const items = [
        { label: 'Show only this', run: () => { _hidden = new Set([..._orderedCategories().map(c => c.id)].filter(x => x !== id)); _onChange(); } },
        { label: 'Show all', run: () => { _hidden.clear(); _onChange(); } },
    ];
    if (cat && !cat.builtin) {
        const used = _countByCategory().get(id) ?? 0;
        items.push({ separator: true }, {
            label: `Delete "${cat.name}"…`, danger: true,
            confirm: used ? `Click again: ${used} node(s) become uncategorized` : 'Click again to delete',
            run: () => removeCategory(id),
        });
    }
    openMenu(_below(pill), items);
}

/** Enter focuses the best match; a miss flashes the box red until the next keystroke. */
function _bindSearch(input, focusSearch) {
    if (!input) return;
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            e.stopPropagation(); // the document-level Escape handler would close the whole editor modal
            input.value = '';
            input.classList.remove('se-mg-miss');
            return;
        }
        if (e.key !== 'Enter') return;
        e.preventDefault();
        input.classList.toggle('se-mg-miss', !focusSearch(input.value));
    });
    input.addEventListener('input', () => input.classList.remove('se-mg-miss'));
}
