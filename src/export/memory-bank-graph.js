/**
 * @module memory-bank-graph
 * @description Turns the hand-curated Memory Graph into Memory Bank files: one
 * self-contained file per linked node (with its relationships, both directions),
 * `timeline/events.txt` for event nodes, and one file per connected cluster.
 *
 * Pure — no jQuery, DOM or SillyTavern access. Only LINKED nodes are exported:
 * a node with no relationship to another node is treated as unfinished data.
 */

import { sanitizeName, makeUniqueNamer } from './memory-bank-utils.js';
import { findDateInText, compareKeys } from './memory-bank-dates.js';
import { readGraph, linkedNodeIds, edgesByNode, findClusters } from './memory-bank-graph-read.js';

/** Graph folder keys in bank order. */
export const GRAPH_FOLDERS = Object.freeze(['character', 'locations', 'timeline', 'acts', 'entries', 'items', 'factions', 'lore', 'misc', 'clusters']);

/** A category with more nodes than this is written as one `<folder>/all.txt`. */
export const MAX_NODE_FILES = 40;

/** Built-in category id → bank folder and default display name. */
const BUILTIN = Object.freeze({
    character: { folder: 'character', name: 'Character' },
    location:  { folder: 'locations', name: 'Location' },
    event:     { folder: 'timeline',  name: 'Event' },
    act:       { folder: 'acts',      name: 'Act' },
    entry:     { folder: 'entries',   name: 'Entry' },
    item:      { folder: 'items',     name: 'Item' },
    faction:   { folder: 'factions',  name: 'Faction' },
    lore:      { folder: 'lore',      name: 'Lore' },
});

/** Human description of each graph folder (README + panel). */
export const GRAPH_FOLDER_INFO = Object.freeze({
    character: 'One file per character node',
    locations: 'One file per location node',
    timeline:  'All event nodes in one file, in story order',
    acts:      'One file per act node',
    entries:   'One file per story-entry node',
    items:     'One file per item node',
    factions:  'One file per faction node',
    lore:      'One file per lore node',
    misc:      'One subfolder per custom category, plus uncategorized/',
    clusters:  'One file per connected group: members + every relationship',
});

/** @typedef {import('./memory-bank-graph-read.js').BankNode} BankNode */
/** @typedef {import('./memory-bank-graph-read.js').BankGraph} BankGraph */
/** @typedef {{key: string, dir: string, nodes: BankNode[]}} NodeGroup */

const titleOf = node => node.label || 'Untitled node';
const relOf = edge => edge.label || 'related to';

/**
 * Work out where every linked node goes.
 * @param {BankGraph} graph
 * @param {Set<string>} linked
 * @returns {{groups: NodeGroup[], categoryName: (node: BankNode) => string}}
 */
function planGroups(graph, linked) {
    const catById = new Map(graph.categories.map(c => [c.id, c]));
    const uniqueMisc = makeUniqueNamer(['uncategorized']);
    const miscDir = new Map(graph.categories.filter(c => !BUILTIN[c.id])
        .map(c => [c.id, `misc/${uniqueMisc(sanitizeName(c.name || c.id, 'category'))}`]));
    const dirOf = node => BUILTIN[node.categoryId]?.folder ?? miscDir.get(node.categoryId) ?? 'misc/uncategorized';
    const categoryName = node => catById.get(node.categoryId)?.name || BUILTIN[node.categoryId]?.name
        || (miscDir.has(node.categoryId) ? node.categoryId : 'Uncategorized');

    const byDir = new Map();
    for (const node of graph.nodes) {
        if (!linked.has(node.id)) continue;
        const dir = dirOf(node);
        if (!byDir.has(dir)) byDir.set(dir, { key: dir.split('/')[0], dir, nodes: [] });
        byDir.get(dir).nodes.push(node);
    }
    const miscOrder = [...miscDir.values(), 'misc/uncategorized'];
    const rank = g => GRAPH_FOLDERS.indexOf(g.key) * 1000 + Math.max(0, miscOrder.indexOf(g.dir));
    return { groups: [...byDir.values()].sort((a, b) => rank(a) - rank(b)), categoryName };
}

/** Entry nodes sort by entry number when they reference one; others keep graph order. */
function sortEntryNodes(nodes) {
    const num = n => (n.ref?.type === 'entry' && Number.isFinite(Number(n.ref.key)) ? Number(n.ref.key) : Infinity);
    return [...nodes].sort((a, b) => compareKeys(num(a), num(b)) || a.order - b.order);
}

/** Event nodes with a date in their text first (story order), then the rest by creation time. */
function sortEvents(nodes) {
    const keyed = nodes.map(node => ({ node, date: findDateInText(`${node.label}\n${node.text}`) }));
    keyed.sort((a, b) => (a.date ? 0 : 1) - (b.date ? 0 : 1)
        || (a.date && b.date ? a.date.key - b.date.key : a.node.created - b.node.created)
        || a.node.order - b.node.order);
    return keyed;
}

/**
 * Build the text-writing helpers for one graph.
 * @param {BankGraph} graph
 * @param {(node: BankNode) => string} categoryName
 * @param {Object<string, string>} actNames - act id → act name, for `Source: act …`.
 */
function makeWriter(graph, categoryName, actNames) {
    const byId = new Map(graph.nodes.map(n => [n.id, n]));
    const touching = edgesByNode(graph);
    const sourceOf = ({ type, key }) => {
        if (type === 'entry') return `entry #${key.replace(/^#/, '')}`;
        if (type === 'act') return `act ${actNames[key] || key}`;
        return `location ${key}`;
    };
    const relationLine = (node, e) => (e.from === node.id
        ? `→ ${relOf(e)} ${titleOf(byId.get(e.to))}`
        : `← ${titleOf(byId.get(e.from))} ${relOf(e)}`);

    /** Self-contained block: heading, category, source, text, relationships. */
    const nodeBlock = (node, dateRaw = '') => {
        const head = [`# ${titleOf(node)}`, `Category: ${categoryName(node)}`];
        if (node.ref) head.push(`Source: ${sourceOf(node.ref)}`);
        if (dateRaw) head.push(`Date: ${dateRaw}`);
        const rels = touching.get(node.id).map(e => relationLine(node, e));
        const parts = [head.join('\n')];
        if (node.text) parts.push(node.text);
        parts.push(['Relationships:', ...(rels.length ? rels : ['(none)'])].join('\n'));
        return parts.join('\n\n');
    };
    const edgeLine = e => `${titleOf(byId.get(e.from))} → ${relOf(e)} → ${titleOf(byId.get(e.to))}`;
    return { nodeBlock, edgeLine, degree: node => touching.get(node.id).length };
}

/** Files for one category folder: one per node, or `all.txt` above the limit. */
function groupFiles(group, writer, categoryName) {
    const nodes = group.key === 'entries' ? sortEntryNodes(group.nodes) : group.nodes;
    if (nodes.length > MAX_NODE_FILES) {
        const head = `ALL ${categoryName(nodes[0]).toUpperCase()} — ${nodes.length} nodes (combined into one file: more than ${MAX_NODE_FILES})`;
        const body = nodes.map(n => writer.nodeBlock(n)).join('\n\n---\n\n');
        return [{ path: `${group.dir}/all.txt`, content: `${head}\n\n${body}\n` }];
    }
    const unique = makeUniqueNamer(['all']);
    return nodes.map(n => ({ path: `${group.dir}/${unique(sanitizeName(titleOf(n), 'node'))}.txt`, content: `${writer.nodeBlock(n)}\n` }));
}

function eventsFile(group, writer) {
    const sorted = sortEvents(group.nodes);
    const head = [
        'TIMELINE — events from the Memory Graph',
        `${sorted.length} event(s): those with a date in their text first, in story order; the rest in the order they were created.`,
    ].join('\n');
    const body = sorted.map(({ node, date }) => writer.nodeBlock(node, date?.raw)).join('\n\n---\n\n');
    return [{ path: 'timeline/events.txt', content: `${head}\n\n${body}\n` }];
}

function clusterFiles(graph, writer, categoryName) {
    return findClusters(graph).map((members, i) => {
        const top = members.reduce((best, n) => (writer.degree(n) > writer.degree(best) ? n : best));
        const ids = new Set(members.map(n => n.id));
        const edges = graph.edges.filter(e => ids.has(e.from));
        const lines = [
            `CLUSTER ${i + 1} — ${titleOf(top)} and ${members.length - 1} connected node(s)`,
            `${members.length} nodes, ${edges.length} relationship(s). Read "A → x → B" as "A x B".`,
            '', 'Members:', ...members.map(n => `- ${titleOf(n)} (${categoryName(n)})`),
            '', 'Relationships:', ...edges.map(writer.edgeLine),
        ];
        return { path: `clusters/cluster-${i + 1}-${sanitizeName(titleOf(top), 'node')}.txt`, content: lines.join('\n') + '\n' };
    });
}

/**
 * Compile Memory Graph files (paths relative to the bank root).
 * @param {unknown} rawGraph - `state.memoryGraph` (anything; garbage → no files).
 * @param {{include?: Iterable<string>, actNames?: Object<string, string>}} [opts]
 * @returns {Array<{path: string, content: string}>}
 */
export function buildGraphFiles(rawGraph, opts = {}) {
    const graph = readGraph(rawGraph);
    const include = new Set(opts.include ?? GRAPH_FOLDERS);
    const { groups, categoryName } = planGroups(graph, linkedNodeIds(graph));
    const writer = makeWriter(graph, categoryName, opts.actNames ?? {});
    const files = groups.filter(g => include.has(g.key))
        .flatMap(g => (g.key === 'timeline' ? eventsFile(g, writer) : groupFiles(g, writer, categoryName)));
    if (include.has('clusters')) files.push(...clusterFiles(graph, writer, categoryName));
    return files;
}

/**
 * Counts for the README and the panel checklist.
 * @param {unknown} rawGraph
 * @returns {{nodes: number, linked: number, skipped: number, links: number, clusters: number, folders: Array<{key: string, count: number}>}}
 */
export function describeGraph(rawGraph) {
    const graph = readGraph(rawGraph);
    const linked = linkedNodeIds(graph);
    const { groups } = planGroups(graph, linked);
    const clusters = findClusters(graph).length;
    const counts = new Map();
    for (const g of groups) counts.set(g.key, (counts.get(g.key) ?? 0) + g.nodes.length);
    if (clusters) counts.set('clusters', clusters);
    return {
        nodes:   graph.nodes.length,
        linked:  linked.size,
        skipped: graph.nodes.length - linked.size,
        links:   graph.edges.filter(e => linked.has(e.from)).length,
        clusters,
        folders: GRAPH_FOLDERS.filter(k => counts.has(k)).map(key => ({ key, count: counts.get(key) })),
    };
}
