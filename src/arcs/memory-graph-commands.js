/**
 * @module memory-graph-commands
 * @description Named, undoable Memory Graph operations used by the context menu, the
 * editor, the link gestures and the edge popover. Each one applies a pure model mutator
 * (memory-graph-model.js) and commits it through memory-graph-edits.js.
 * No DOM here — UI flow (which popover opens next) lives in the UI modules.
 */

import { state } from '../core/state.js';
import {
    addNode, updateNode, deleteNode, addEdge, updateEdge, deleteEdge,
    addCategory, deleteCategory, getNode, getCategory, removeManualNodes,
} from './memory-graph-model.js';
import { createEmptyGraph } from './memory-graph-schema.js';
import { syncStoryNodes, restoreHiddenRefs, countRestorableHidden } from './memory-graph-sync.js';
import { listStoryItems } from './memory-graph-data.js';
import { commitGraph } from './memory-graph-edits.js';

/** The story's entries / locations / acts as story-sync items. */
export function currentStoryItems() {
    return listStoryItems({ entries: state.entries.values(), acts: state.acts.values() });
}

/** @returns {number} hidden story nodes that would come back (their story item still exists) */
export function countRestorableStoryNodes() {
    return countRestorableHidden(state.memoryGraph, currentStoryItems());
}

/** Label used in undo descriptions. */
const nameOf = id => `"${getNode(state.memoryGraph, id)?.label || 'unnamed'}"`;

/**
 * Create a node.
 * @param {{ label?: string, text?: string, categoryId?: string|null, x?: number, y?: number }} fields
 * @param {{ amend?: boolean }} [opts]
 * @returns {string|null} the new node id
 */
export function createNode(fields, opts = {}) {
    const { graph, node } = addNode(state.memoryGraph, fields);
    const named = fields.label ? ` "${fields.label}"` : '';
    commitGraph('Create node' + named, graph, opts);
    return node.id;
}

/** @param {string} id @param {{ label?: string, text?: string, categoryId?: string|null }} patch */
export function editNode(id, patch) {
    const label = nameOf(id);
    return commitGraph(`Edit node ${label}`, updateNode(state.memoryGraph, id, patch));
}

/** @param {string} id @param {string|null} categoryId */
export function setNodeCategory(id, categoryId) {
    const cat = categoryId ? getCategory(state.memoryGraph, categoryId)?.name : 'none';
    return commitGraph(`Set ${nameOf(id)} category → ${cat}`, updateNode(state.memoryGraph, id, { categoryId }));
}

/** Delete a node and its edges. */
export function removeNode(id) {
    return commitGraph(`Delete node ${nameOf(id)}`, deleteNode(state.memoryGraph, id));
}

/**
 * Link two nodes (directed). Returns the new edge, or null for self-loops / duplicates.
 * @param {string} from @param {string} to @param {string} [label]
 */
export function linkNodes(from, to, label = '') {
    const { graph, edge } = addEdge(state.memoryGraph, { from, to, label });
    if (edge) commitGraph(`Link ${nameOf(from)} → ${nameOf(to)}`, graph);
    return edge;
}

/** @param {string} id @param {string} label @param {{ amend?: boolean }} [opts] */
export function labelEdge(id, label, opts = {}) {
    const desc = label.trim() ? `Label link "${label.trim()}"` : 'Clear link label';
    return commitGraph(desc, updateEdge(state.memoryGraph, id, { label }), opts);
}

export function removeEdge(id) {
    const e = state.memoryGraph.edges.find(x => x.id === id);
    if (!e) return false;
    return commitGraph(`Remove link ${nameOf(e.from)} → ${nameOf(e.to)}`, deleteEdge(state.memoryGraph, id));
}

/**
 * @param {string} name @param {string} color
 * @returns {any|null} the category, or null when the name is empty / taken
 */
export function createCategory(name, color) {
    const { graph, category } = addCategory(state.memoryGraph, { name, color });
    if (category) commitGraph(`New category "${category.name}"`, graph);
    return category;
}

export function removeCategory(id) {
    const cat = getCategory(state.memoryGraph, id);
    return !!cat && commitGraph(`Delete category "${cat.name}"`, deleteCategory(state.memoryGraph, id));
}

/** Clear `hiddenRefs`; the next refresh re-syncs those story nodes. */
export function restoreHiddenStoryNodes() {
    const n = countRestorableStoryNodes();
    return commitGraph(`Restore ${n} hidden story node${n === 1 ? '' : 's'}`, restoreHiddenRefs(state.memoryGraph));
}

/**
 * "＋ Add a context node" from the edge popover: a new node that explains the relationship
 * (e.g. A —sister of→ B, context "fell out over the inheritance"). It sits above the link's
 * midpoint and points at BOTH ends with an "about" edge, so the context is remembered with
 * each of them. Folded into the link's undo step.
 * @param {string} edgeId
 * @param {string|null} categoryId
 * @param {{ x: number, y: number }} at - canvas position for the new node
 * @param {{ amend?: boolean }} [opts] - amend right after drawing the link
 * @returns {string|null} the new node id
 */
export function addContextNode(edgeId, categoryId, at, opts = {}) {
    const e = state.memoryGraph.edges.find(x => x.id === edgeId);
    if (!e) return null;
    const added = addNode(state.memoryGraph, { label: '', text: '', categoryId, x: at.x, y: at.y });
    const { node } = added;
    let graph = addEdge(added.graph, { from: node.id, to: e.from, label: 'about' }).graph;
    graph = addEdge(graph, { from: node.id, to: e.to, label: 'about' }).graph;
    commitGraph('Add context node', graph, opts);
    return node.id;
}

/**
 * Hard reset: only the story nodes of the current entries / locations / acts remain (fresh,
 * unplaced). Hand-made nodes, links, custom categories, hidden refs and positions are gone.
 * One graph undo step brings everything back.
 * @returns {boolean}
 */
export function resetGraphToStory() {
    return commitGraph('Reset memory graph', syncStoryNodes(createEmptyGraph(), currentStoryItems()));
}

/**
 * Soft reset: remove only the user's own (hand-made) nodes and their links. One undo step.
 * @returns {boolean}
 */
export function resetManualNodes() {
    return commitGraph('Remove my nodes', removeManualNodes(state.memoryGraph));
}
