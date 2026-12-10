/**
 * @module memory-graph-model
 * @description Pure lookups and mutators for the hand-built Memory Graph (`state.memoryGraph`).
 *
 * No jQuery, DOM, vis-network or state imports: every function takes plain objects and
 * returns plain objects, so it runs in plain Node. The shape, ids and `normalizeGraph` live
 * in memory-graph-schema.js; story sync and entry renumbering in memory-graph-sync.js. Both
 * are re-exported here so callers can treat this module as the graph API.
 * Self-loops (an edge from a node to itself) can never exist: `addEdge` rejects them.
 *
 * ## Immutability
 * Mutators never touch their input. `add*` return `{ graph, <item> }` (item is null when the
 * change was rejected); `update*` / `delete*` / sync return a graph, and return the SAME
 * object when nothing changed — so `next === graph` means "no-op, don't commit".
 */

import { makeId, refToken, normalizeNode, str, finite, HEX_RE, FALLBACK_COLOR } from './memory-graph-schema.js';

export {
    MG_VERSION, BUILTIN_CATEGORIES, REF_CATEGORY, makeId, refToken, createEmptyGraph, normalizeGraph,
    describeGraph, hasManualContent,
} from './memory-graph-schema.js';
export {
    syncStoryNodes, restoreHiddenRefs, countRestorableHidden, remapEntryRefs, captureEntryRefs, restoreEntryRefs,
} from './memory-graph-sync.js';

// ─── Lookups ─────────────────────────────────────────────────────────────────

/** @returns {any|null} */
export function getCategory(graph, id) {
    return graph.categories.find(c => c.id === id) ?? null;
}

/** @returns {any|null} */
export function getNode(graph, id) {
    return graph.nodes.find(n => n.id === id) ?? null;
}

/** @returns {number} How many edges touch the node. */
export function countNodeEdges(graph, id) {
    return graph.edges.filter(e => e.from === id || e.to === id).length;
}

// ─── Nodes ───────────────────────────────────────────────────────────────────

/**
 * @param {any} graph
 * @param {{ label?: string, text?: string, categoryId?: string|null, x?: number, y?: number, ref?: any }} fields
 * @returns {{ graph: any, node: any }}
 */
export function addNode(graph, fields = {}) {
    const now = Date.now();
    const catIds = new Set(graph.categories.map(c => c.id));
    const node = normalizeNode({ ...fields, id: makeId('n'), created: now, updated: now }, catIds, now);
    return { graph: { ...graph, nodes: [...graph.nodes, node] }, node };
}

const CONTENT_KEYS = ['label', 'text', 'categoryId'];

/** The value a content field would get from `patch` (unknown category → null). */
function cleanFieldValue(graph, key, patch) {
    if (key !== 'categoryId') return str(patch[key]);
    const id = patch.categoryId ?? null;
    return id !== null && getCategory(graph, id) ? id : null;
}

/** Fields of `patch` that really change `node`, with the edited flags a story node needs. */
function diffNode(graph, node, patch) {
    const changes = {};
    for (const key of CONTENT_KEYS) {
        if (!(key in patch)) continue;
        const value = cleanFieldValue(graph, key, patch);
        if (value !== node[key]) changes[key] = value;
    }
    if (node.ref && 'label' in changes) changes.labelEdited = true;
    if (node.ref && 'text' in changes) changes.textEdited = true;
    for (const axis of ['x', 'y']) {
        const v = finite(patch[axis]);
        if (v !== undefined && v !== node[axis]) changes[axis] = v;
    }
    return changes;
}

/**
 * Update label / text / categoryId / x / y. Editing a story node's label or text marks it
 * `labelEdited` / `textEdited`, so the story sync never overwrites the user's words.
 * Position-only changes don't bump `updated`.
 */
export function updateNode(graph, id, patch) {
    const node = getNode(graph, id);
    if (!node) return graph;
    const changes = diffNode(graph, node, patch);
    if (!Object.keys(changes).length) return graph;
    const touched = CONTENT_KEYS.some(k => k in changes);
    const next = { ...node, ...changes, ...(touched ? { updated: Date.now() } : {}) };
    return { ...graph, nodes: graph.nodes.map(n => (n.id === id ? next : n)) };
}

/**
 * Save many positions at once (drag end / layout settle). No `updated` bump.
 * @param {any} graph
 * @param {Object<string, {x: number, y: number}>} positions
 */
export function moveNodes(graph, positions) {
    let changed = false;
    const nodes = graph.nodes.map(n => {
        const p = positions[n.id];
        if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return n;
        const x = Math.round(p.x);
        const y = Math.round(p.y);
        if (x === n.x && y === n.y) return n;
        changed = true;
        return { ...n, x, y };
    });
    return changed ? { ...graph, nodes } : graph;
}

/** Delete a node and every edge touching it. A deleted story node is remembered in `hiddenRefs`. */
export function deleteNode(graph, id) {
    const node = getNode(graph, id);
    if (!node) return graph;
    const hiddenRefs = node.ref ? [...new Set([...graph.hiddenRefs, refToken(node.ref)])] : graph.hiddenRefs;
    return {
        ...graph,
        nodes: graph.nodes.filter(n => n.id !== id),
        edges: graph.edges.filter(e => e.from !== id && e.to !== id),
        hiddenRefs,
    };
}

// ─── Edges ───────────────────────────────────────────────────────────────────

/**
 * Add a directed edge. Rejected (edge null) for self-loops, missing ends or an exact
 * duplicate from → to (the reverse direction is allowed).
 * @returns {{ graph: any, edge: any }}
 */
export function addEdge(graph, { from, to, label = '' }) {
    const valid = from !== to && getNode(graph, from) && getNode(graph, to)
        && !graph.edges.some(e => e.from === from && e.to === to);
    if (!valid) return { graph, edge: null };
    const edge = { id: makeId('e'), from, to, label: str(label).trim() };
    return { graph: { ...graph, edges: [...graph.edges, edge] }, edge };
}

export function updateEdge(graph, id, { label }) {
    const edge = graph.edges.find(e => e.id === id);
    const next = str(label).trim();
    if (!edge || edge.label === next) return graph;
    return { ...graph, edges: graph.edges.map(e => (e.id === id ? { ...e, label: next } : e)) };
}

export function deleteEdge(graph, id) {
    return graph.edges.some(e => e.id === id) ? { ...graph, edges: graph.edges.filter(e => e.id !== id) } : graph;
}

// ─── Categories ──────────────────────────────────────────────────────────────

/**
 * Add a user category. Rejected (category null) when the name is empty or already used
 * (case-insensitive). Bad colours fall back to Monokai grey.
 * @returns {{ graph: any, category: any }}
 */
export function addCategory(graph, { name, color }) {
    const clean = str(name).trim();
    const taken = graph.categories.some(c => c.name.toLowerCase() === clean.toLowerCase());
    if (!clean || taken) return { graph, category: null };
    const category = { id: makeId('cat'), name: clean, color: HEX_RE.test(str(color)) ? color : FALLBACK_COLOR, builtin: false };
    return { graph: { ...graph, categories: [...graph.categories, category] }, category };
}

/** Delete a user category (built-ins are kept); its nodes become uncategorised. */
export function deleteCategory(graph, id) {
    const cat = getCategory(graph, id);
    if (!cat || cat.builtin) return graph;
    return {
        ...graph,
        categories: graph.categories.filter(c => c.id !== id),
        nodes: graph.nodes.map(n => (n.categoryId === id ? { ...n, categoryId: null } : n)),
    };
}

/**
 * Drop every hand-made node (no story `ref`) and the links touching them. Story nodes, their
 * links to each other, categories and positions stay.
 * @param {any} graph
 * @returns {any} the same object when there is nothing to remove
 */
export function removeManualNodes(graph) {
    const keep = graph.nodes.filter(n => n.ref);
    if (keep.length === graph.nodes.length) return graph;
    const ids = new Set(keep.map(n => n.id));
    return { ...graph, nodes: keep, edges: graph.edges.filter(e => ids.has(e.from) && ids.has(e.to)) };
}
