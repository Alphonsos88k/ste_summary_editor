/**
 * @module memory-graph-sync
 * @description Pure helpers that keep the Memory Graph's story nodes (nodes with a `ref`)
 * in step with the story. No jQuery, DOM, vis-network or state imports.
 *
 * - `syncStoryNodes` mirrors entries / locations / acts into the graph.
 * - `remapEntryRefs` follows entry renumbering (split, new entry, move, swap, merge, delete):
 *   entry story nodes are keyed by entry number, so every renumbering path must call it.
 *   **Deleted entries:** a linked node is kept as a plain node (label, text, category,
 *   position and links survive; only the story link is dropped), an unlinked one is
 *   removed, and its `hiddenRefs` token is dropped. Without this a later entry that takes
 *   the freed number would inherit the old node and its links.
 * - `captureEntryRefs` / `restoreEntryRefs` let entry undo (snapshotState/restoreSnapshot)
 *   put entry refs back without touching anything else in the graph (positions, links).
 */

import { REF_TYPES, REF_CATEGORY, makeId, refToken } from './memory-graph-schema.js';

const ENTRY_PREFIX = 'entry:';

// ─── Story sync ──────────────────────────────────────────────────────────────

/** Bring hidden (deleted) story nodes back on the next sync. */
export function restoreHiddenRefs(graph) {
    return graph.hiddenRefs.length ? { ...graph, hiddenRefs: [] } : graph;
}

/**
 * How many hidden story nodes would really come back (their story item still exists).
 * @param {any} graph
 * @param {{ entry: any[], location: any[], act: any[] }} items - from listStoryItems()
 */
export function countRestorableHidden(graph, items) {
    const wanted = indexStoryItems(items);
    return graph.hiddenRefs.filter(t => wanted.has(t)).length;
}

function syncExistingNode(node, item) {
    const label = node.labelEdited ? node.label : item.label;
    const text  = node.textEdited ? node.text : item.text;
    return label === node.label && text === node.text ? node : { ...node, label, text };
}

/**
 * Mirror the story into the graph: every entry / location / act gets a `ref` node (unless
 * the user deleted it → `hiddenRefs`). Unedited labels/texts follow the story. A story node
 * whose item vanished is removed — unless it has edges, then the user's work is kept.
 * Never creates edges.
 * @param {any} graph
 * @param {{ entry: any[], location: any[], act: any[] }} items - from listStoryItems()
 * @returns {any} Same object when nothing changed.
 */
export function syncStoryNodes(graph, items) {
    const wanted = indexStoryItems(items);
    const kept = syncKnownStoryNodes(graph, wanted);
    const hidden = new Set(graph.hiddenRefs);
    const now = Date.now();
    const added = [];
    for (const [token, { type, item }] of wanted) {
        if (kept.seen.has(token) || hidden.has(token)) continue;
        added.push({ id: makeId('n'), label: item.label, text: item.text, categoryId: REF_CATEGORY[type],
            ref: { type, key: item.key }, created: now, updated: now });
    }
    if (!kept.changed && !added.length) return graph;
    return { ...graph, nodes: [...kept.nodes, ...added] };
}

/** token ("entry:12") → { type, item } */
function indexStoryItems(items) {
    const wanted = new Map();
    for (const type of REF_TYPES) {
        for (const item of items?.[type] ?? []) wanted.set(`${type}:${item.key}`, { type, item });
    }
    return wanted;
}

/** Update / drop the graph's existing story nodes; hand-made nodes pass through. */
function syncKnownStoryNodes(graph, wanted) {
    const linked = linkedIds(graph);
    const seen = new Set();
    const nodes = [];
    let changed = false;
    for (const node of graph.nodes) {
        if (!node.ref) { nodes.push(node); continue; }
        const token = refToken(node.ref);
        const match = wanted.get(token);
        if (!match && !linked.has(node.id)) { changed = true; continue; } // vanished + unlinked
        seen.add(token);
        const next = match ? syncExistingNode(node, match.item) : node;
        if (next !== node) changed = true;
        nodes.push(next);
    }
    return { nodes, seen, changed };
}

// ─── Entry renumbering ───────────────────────────────────────────────────────

const linkedIds = graph => new Set(graph.edges.flatMap(e => [e.from, e.to]));

const PLAIN_TITLE_WORDS = 6;

/** Title for an orphaned entry node whose "#N" label no longer means anything. */
function titleFromText(text, fallback) {
    const words = String(text ?? '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return fallback;
    return words.slice(0, PLAIN_TITLE_WORDS).join(' ') + (words.length > PLAIN_TITLE_WORDS ? '…' : '');
}

/** A story node that lost its story item: plain node (kept work) — no ref, no edited flags. */
function toPlainNode(node) {
    const plain = { ...node };
    if (node.ref?.type === 'entry' && !node.labelEdited) plain.label = titleFromText(node.text, node.label);
    delete plain.ref;
    delete plain.labelEdited;
    delete plain.textEdited;
    return plain;
}

/** @returns {(n: number) => number} */
function toMapFn(mapping) {
    if (typeof mapping === 'function') return mapping;
    if (mapping instanceof Map) return n => (mapping.has(n) ? mapping.get(n) : n);
    return n => n;
}

/** New key for one entry number: null = removed, same string = unchanged. */
function nextEntryKey(key, mapNum, removed) {
    const old = Number(key);
    if (!Number.isFinite(old)) return key;
    if (removed.has(old)) return null;
    const next = mapNum(old);
    return Number.isFinite(next) ? String(next) : key;
}

function remapHiddenTokens(tokens, mapNum, removed) {
    let changed = false;
    const out = [];
    for (const t of tokens) {
        if (!t.startsWith(ENTRY_PREFIX)) { out.push(t); continue; }
        const key = nextEntryKey(t.slice(ENTRY_PREFIX.length), mapNum, removed);
        if (key === null) { changed = true; continue; }
        const next = ENTRY_PREFIX + key;
        if (next !== t) changed = true;
        out.push(next);
    }
    return changed ? [...new Set(out)] : tokens;
}

/**
 * Follow an entry renumbering. Every old number is mapped at once (a swap A↔B works).
 * @param {any} graph
 * @param {Map<number, number> | ((oldNum: number) => number) | null} mapping - old → new
 *        (numbers it leaves alone stay put)
 * @param {Iterable<number>} [removed] - OLD numbers of deleted entries
 * @returns {any} Same object when nothing changed.
 */
export function remapEntryRefs(graph, mapping, removed = []) {
    const mapNum = toMapFn(mapping);
    const gone = new Set(removed);
    const linked = linkedIds(graph);
    let changed = false;
    const nodes = [];
    for (const node of graph.nodes) {
        if (node.ref?.type !== 'entry') { nodes.push(node); continue; }
        const key = nextEntryKey(node.ref.key, mapNum, gone);
        if (key === node.ref.key) { nodes.push(node); continue; }
        changed = true;
        if (key !== null) nodes.push({ ...node, ref: { type: 'entry', key } });
        else if (linked.has(node.id)) nodes.push(toPlainNode(node));
    }
    const hiddenRefs = remapHiddenTokens(graph.hiddenRefs, mapNum, gone);
    if (!changed && hiddenRefs === graph.hiddenRefs) return graph;
    return { ...graph, nodes, hiddenRefs };
}

// ─── Entry undo ──────────────────────────────────────────────────────────────

/**
 * Record which node points at which entry (for snapshotState).
 * @returns {{ refs: Array<[string, string]>, hidden: string[] }}
 */
export function captureEntryRefs(graph) {
    if (!graph) return { refs: [], hidden: [] };
    return {
        refs: graph.nodes.filter(n => n.ref?.type === 'entry').map(n => [n.id, n.ref.key]),
        hidden: graph.hiddenRefs.filter(t => t.startsWith(ENTRY_PREFIX)),
    };
}

/** Put one node's entry ref back to the captured key (null = it had none → leave it). */
function restoreNodeRef(node, key) {
    if (node.ref?.type === 'entry' && node.ref.key === key) return node;
    if (node.ref && node.ref.type !== 'entry') return node;
    return { ...node, ref: { type: 'entry', key } };
}

/**
 * Undo entry renumbering in the graph: captured nodes get their entry ref back; an entry
 * node created since then whose key a restored node claims again is dropped (kept as a plain
 * node if linked). Positions, labels, links and non-entry refs are untouched.
 * @param {any} graph
 * @param {ReturnType<typeof captureEntryRefs>} captured
 * @returns {any} Same object when nothing changed.
 */
export function restoreEntryRefs(graph, captured) {
    if (!graph || !captured) return graph;
    const ctx = {
        want: new Map(captured.refs),
        claimed: new Set(captured.refs.filter(([id]) => graph.nodes.some(n => n.id === id)).map(([, key]) => key)),
        linked: linkedIds(graph),
    };
    let changed = false;
    const nodes = [];
    for (const node of graph.nodes) {
        const next = restoredNode(node, ctx);
        if (next !== node) changed = true;
        if (next) nodes.push(next);
    }
    const hiddenRefs = restoredHiddenTokens(graph.hiddenRefs, captured.hidden);
    if (!changed && hiddenRefs === graph.hiddenRefs) return graph;
    return { ...graph, nodes, hiddenRefs };
}

/** One node after an entry undo; null = drop it. */
function restoredNode(node, { want, claimed, linked }) {
    if (want.has(node.id)) return restoreNodeRef(node, want.get(node.id));
    if (node.ref?.type !== 'entry' || !claimed.has(node.ref.key)) return node;
    return linked.has(node.id) ? toPlainNode(node) : null; // a newer node on a key the undo gives back
}

/** Captured entry tokens + the current non-entry tokens (same array when unchanged). */
function restoredHiddenTokens(current, capturedEntryTokens) {
    const others = current.filter(t => !t.startsWith(ENTRY_PREFIX));
    const next = [...new Set([...others, ...capturedEntryTokens])];
    const same = next.length === current.length && next.every(t => current.includes(t));
    return same ? current : next;
}
