/**
 * @module memory-graph-schema
 * @description Shape, ids and normalisation of the hand-built Memory Graph
 * (`state.memoryGraph`). Pure: no jQuery, DOM, vis-network or state imports.
 *
 * ## Shape (version 1)
 * ```
 * { version: 1,
 *   nodes:      [{ id, label, text, categoryId|null, x?, y?, ref?: { type, key },
 *                  labelEdited?, textEdited?, created, updated }],
 *   edges:      [{ id, from, to, label }],            // directed from → to
 *   categories: [{ id, name, color, builtin }],
 *   hiddenRefs: ['entry:12', 'location:the docks', 'act:3'] }  // deleted story nodes
 * ```
 * `normalizeGraph` turns any saved or garbage value into a valid graph. Self-loops (an
 * edge from a node to itself) are dropped.
 */

export const MG_VERSION = 1;

/** Built-in categories (fixed ids, can't be deleted). */
export const BUILTIN_CATEGORIES = Object.freeze([
    { id: 'character', name: 'Character', color: '#f92672', builtin: true },
    { id: 'location',  name: 'Location',  color: '#66d9e8', builtin: true },
    { id: 'event',     name: 'Event',     color: '#fd971f', builtin: true },
    { id: 'item',      name: 'Item',      color: '#e6db74', builtin: true },
    { id: 'faction',   name: 'Faction',   color: '#ae81ff', builtin: true },
    { id: 'lore',      name: 'Lore',      color: '#a6e22e', builtin: true },
    { id: 'act',       name: 'Act',       color: '#5c9cff', builtin: true },
    { id: 'entry',     name: 'Entry',     color: '#8fbcbb', builtin: true },
].map(c => Object.freeze(c)));

/** Default category for nodes synced from the story, per ref type. */
export const REF_CATEGORY = Object.freeze({ entry: 'entry', location: 'location', act: 'act' });

export const REF_TYPES = new Set(['entry', 'location', 'act']);
const BUILTIN_IDS = new Set(BUILTIN_CATEGORIES.map(c => c.id));
export const FALLBACK_COLOR = '#75715e';
export const HEX_RE = /^#[0-9a-f]{6}$/i;

let _idSeq = 0;

/** @param {'n'|'e'|'cat'} prefix @returns {string} e.g. `n_lq3k9x2ab4f0` (a counter keeps same-ms ids unique) */
export function makeId(prefix) {
    _idSeq = (_idSeq + 1) % 1296;
    return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}${_idSeq.toString(36)}`;
}

/** @returns {string} Ref token used in `hiddenRefs`, e.g. "entry:12". */
export const refToken = ref => `${ref.type}:${ref.key}`;

export function createEmptyGraph() {
    return { version: MG_VERSION, nodes: [], edges: [], categories: BUILTIN_CATEGORIES.map(c => ({ ...c })), hiddenRefs: [] };
}

// ─── Normalisation ───────────────────────────────────────────────────────────

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
export const str = v => (typeof v === 'string' ? v : '');
export const finite = v => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

function normalizeCategories(raw) {
    const out = [];
    const seen = new Set();
    for (const c of Array.isArray(raw) ? raw : []) {
        if (!isObj(c) || !str(c.id) || !str(c.name).trim() || seen.has(c.id)) continue;
        seen.add(c.id);
        out.push({ id: c.id, name: c.name.trim(), color: HEX_RE.test(str(c.color)) ? c.color : FALLBACK_COLOR, builtin: BUILTIN_IDS.has(c.id) });
    }
    const missing = BUILTIN_CATEGORIES.filter(b => !seen.has(b.id)).map(b => ({ ...b }));
    return [...missing, ...out];
}

function normalizeRef(ref) {
    if (!isObj(ref) || !REF_TYPES.has(ref.type)) return undefined;
    const key = typeof ref.key === 'number' && Number.isFinite(ref.key) ? String(ref.key) : str(ref.key);
    return key ? { type: ref.type, key } : undefined;
}

/**
 * One clean node (unknown category → null, bad coordinates dropped).
 * @param {any} n @param {Set<string>} catIds @param {number} now
 */
export function normalizeNode(n, catIds, now) {
    const node = {
        id: n.id, label: str(n.label), text: str(n.text),
        categoryId: catIds.has(n.categoryId) ? n.categoryId : null,
        created: finite(n.created) ?? now, updated: finite(n.updated) ?? now,
    };
    const x = finite(n.x);
    const y = finite(n.y);
    if (x !== undefined && y !== undefined) Object.assign(node, { x, y });
    const ref = normalizeRef(n.ref);
    if (ref) node.ref = ref;
    if (n.labelEdited === true) node.labelEdited = true;
    if (n.textEdited === true) node.textEdited = true;
    return node;
}

function normalizeEdges(raw, nodeIds) {
    const out = [];
    const ids = new Set();
    const pairs = new Set();
    for (const e of Array.isArray(raw) ? raw : []) {
        if (!isObj(e) || !nodeIds.has(e.from) || !nodeIds.has(e.to) || e.from === e.to) continue;
        const pair = `${e.from}\u0000${e.to}`;
        if (pairs.has(pair)) continue;
        const id = str(e.id) && !ids.has(e.id) ? e.id : makeId('e');
        ids.add(id);
        pairs.add(pair);
        out.push({ id, from: e.from, to: e.to, label: str(e.label) });
    }
    return out;
}

/**
 * Turn anything (old save, imported JSON, garbage) into a valid graph.
 * Fills defaults, drops broken nodes/edges, ensures the built-in categories exist.
 * @param {any} raw
 * @returns {ReturnType<typeof createEmptyGraph>}
 */
export function normalizeGraph(raw) {
    if (!isObj(raw)) return createEmptyGraph();
    const now = Date.now();
    const categories = normalizeCategories(raw.categories);
    const catIds = new Set(categories.map(c => c.id));
    const nodes = [];
    const nodeIds = new Set();
    for (const n of Array.isArray(raw.nodes) ? raw.nodes : []) {
        if (!isObj(n) || !str(n.id) || nodeIds.has(n.id)) continue;
        nodeIds.add(n.id);
        nodes.push(normalizeNode(n, catIds, now));
    }
    const hiddenRefs = [...new Set((Array.isArray(raw.hiddenRefs) ? raw.hiddenRefs : []).filter(t => typeof t === 'string' && t))];
    return { version: MG_VERSION, nodes, edges: normalizeEdges(raw.edges, nodeIds), categories, hiddenRefs };
}

/**
 * What a graph holds, for the Reset confirmation and the backup rule.
 * @param {any} graph
 * @returns {{ nodes: number, edges: number, customCategories: number, manualNodes: number }}
 */
export function describeGraph(graph) {
    const g = graph ?? createEmptyGraph();
    return {
        nodes: g.nodes.length,
        edges: g.edges.length,
        customCategories: g.categories.filter(c => !c.builtin).length,
        manualNodes: g.nodes.filter(n => !n.ref).length,
    };
}

/** @returns {boolean} true when the graph holds the user's own work (any link or hand-made node). */
export function hasManualContent(graph) {
    const d = describeGraph(graph);
    return d.edges > 0 || d.manualNodes > 0;
}
