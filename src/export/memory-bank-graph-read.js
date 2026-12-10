/**
 * @module memory-bank-graph-read
 * @description Tolerant reader for the Memory Graph (`state.memoryGraph`) as seen
 * by the Memory Bank export, plus the link analysis the export needs: which nodes
 * are linked, each node's relationships, and connected clusters.
 *
 * Pure — no jQuery, DOM or SillyTavern access. Never imports from src/arcs/: the
 * graph arrives as a plain argument, and anything missing or malformed is treated
 * as empty. Only the fields below are copied, so nothing else on a node (e.g. a
 * future notes field, `labelEdited`, positions) can leak into exported files.
 */

import { oneLine } from './memory-bank-utils.js';

/**
 * @typedef {object} BankNode
 * @property {string} id
 * @property {string} label - Single-line label ('' when unnamed).
 * @property {string} text
 * @property {string|null} categoryId
 * @property {{type: string, key: string}|null} ref
 * @property {number} created - Milliseconds (0 when unknown).
 * @property {number} order - Position in the original node list.
 */
/** @typedef {{id: string, from: string, to: string, label: string}} BankEdge */
/** @typedef {{id: string, name: string}} BankCategory */
/** @typedef {{nodes: BankNode[], edges: BankEdge[], categories: BankCategory[]}} BankGraph */

const REF_TYPES = new Set(['entry', 'location', 'act']);

/** @param {unknown} v */
const asArray = v => (Array.isArray(v) ? v : []);

/** @param {unknown} id */
const validId = id => (typeof id === 'string' && id !== '') || (typeof id === 'number' && Number.isFinite(id));

/** Creation time as milliseconds: accepts numbers and date strings. */
function toMs(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    const ms = Date.parse(String(value ?? ''));
    return Number.isNaN(ms) ? 0 : ms;
}

function readRef(ref) {
    if (!ref || typeof ref !== 'object' || !REF_TYPES.has(ref.type)) return null;
    const key = oneLine(ref.key);
    return key ? { type: ref.type, key } : null;
}

/** Keep the first item per id. */
function dedupeById(items) {
    const seen = new Set();
    return items.filter(item => !seen.has(item.id) && seen.add(item.id));
}

/**
 * Read any value as a Memory Graph. Garbage → empty graph; edges whose endpoints
 * don't exist are dropped. `hiddenRefs` and node `labelEdited` are ignored.
 * @param {unknown} raw
 * @returns {BankGraph}
 */
export function readGraph(raw) {
    const g = raw && typeof raw === 'object' ? /** @type {Record<string, unknown>} */ (raw) : {};
    const categories = dedupeById(asArray(g.categories)
        .filter(c => c && typeof c.id === 'string' && c.id)
        .map(c => ({ id: c.id, name: oneLine(c.name) })));
    const nodes = dedupeById(asArray(g.nodes)
        .filter(n => n && validId(n.id))
        .map((n, order) => ({
            id:         String(n.id),
            label:      oneLine(n.label),
            text:       String(n.text ?? '').trim(),
            categoryId: typeof n.categoryId === 'string' && n.categoryId ? n.categoryId : null,
            ref:        readRef(n.ref),
            created:    toMs(n.created),
            order,
        })));
    const ids = new Set(nodes.map(n => n.id));
    const edges = asArray(g.edges)
        .filter(e => e && ids.has(String(e.from)) && ids.has(String(e.to)))
        .map(e => ({ id: String(e.id ?? ''), from: String(e.from), to: String(e.to), label: oneLine(e.label) }));
    return { nodes, edges, categories };
}

/**
 * Nodes linked to at least one OTHER node (a self-loop alone doesn't count).
 * Unlinked nodes are left out of the bank.
 * @param {BankGraph} graph
 * @returns {Set<string>} Linked node ids.
 */
export function linkedNodeIds(graph) {
    const linked = new Set();
    for (const e of graph.edges) {
        if (e.from === e.to) continue;
        linked.add(e.from);
        linked.add(e.to);
    }
    return linked;
}

/**
 * Edges touching each node (a self-loop is listed once).
 * @param {BankGraph} graph
 * @returns {Map<string, BankEdge[]>}
 */
export function edgesByNode(graph) {
    const map = new Map(graph.nodes.map(n => [n.id, []]));
    for (const e of graph.edges) {
        map.get(e.from).push(e);
        if (e.to !== e.from) map.get(e.to).push(e);
    }
    return map;
}

/**
 * Connected groups of ≥ 2 nodes (edge direction ignored), biggest first; ties
 * keep original node order. Each group's nodes keep original order too.
 * @param {BankGraph} graph
 * @returns {BankNode[][]}
 */
export function findClusters(graph) {
    const neighbours = new Map(graph.nodes.map(n => [n.id, new Set()]));
    for (const e of graph.edges) {
        if (e.from === e.to) continue;
        neighbours.get(e.from).add(e.to);
        neighbours.get(e.to).add(e.from);
    }
    const byId = new Map(graph.nodes.map(n => [n.id, n]));
    const seen = new Set();
    const groups = [];
    for (const start of graph.nodes) {
        if (seen.has(start.id) || neighbours.get(start.id).size === 0) continue;
        const ids = [start.id];
        seen.add(start.id);
        for (let i = 0; i < ids.length; i++) {
            for (const next of neighbours.get(ids[i])) {
                if (!seen.has(next)) { seen.add(next); ids.push(next); }
            }
        }
        groups.push(ids.map(id => byId.get(id)).sort((a, b) => a.order - b.order));
    }
    return groups.sort((a, b) => b.length - a.length || a[0].order - b[0].order);
}
