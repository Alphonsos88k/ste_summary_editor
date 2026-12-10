/**
 * @module memory-graph-context-menu
 * @description What the Memory Graph's right-click menu offers, per target:
 * - empty canvas → Create node here · New category… · Restore hidden story nodes · Fit view
 * - node         → Edit… · Set category ▸ · Link from here · Delete node
 * - link (edge)  → Edit label… · Remove relationship
 * Rendering lives in memory-graph-menu.js; the actions in memory-graph-commands.js.
 */

import { state } from '../core/state.js';
import { getNode, countNodeEdges } from './memory-graph-model.js';
import { createNode, setNodeCategory, removeNode, removeEdge, restoreHiddenStoryNodes, countRestorableStoryNodes } from './memory-graph-commands.js';
import { openMenu } from './memory-graph-menu.js';
import { openNodeEditor } from './memory-graph-editor.js';
import { openEdgePopover } from './memory-graph-edge-popover.js';
import { openCategoryDialog } from './memory-graph-category-dialog.js';
import { startLinkMode } from './memory-graph-link.js';
import { getSession } from './memory-graph-session.js';

/**
 * Open the right menu for whatever is under the pointer.
 * @param {{ x: number, y: number }} dom - pointer, host DOM coords
 * @param {() => void} fit
 */
export function openGraphContextMenu(dom, fit) {
    const s = getSession();
    if (!s) return;
    const nodeId = s.net.getNodeAt(dom);
    const edgeId = nodeId === undefined ? s.net.getEdgeAt(dom) : undefined;
    let items;
    if (nodeId !== undefined) {
        s.net.selectNodes([nodeId]);
        items = nodeItems(String(nodeId));
    } else if (edgeId !== undefined) {
        s.net.selectEdges([edgeId]);
        items = edgeItems(String(edgeId));
    } else {
        items = canvasItems(s.net.DOMtoCanvas(dom), fit);
    }
    openMenu(_hostToStage(dom), items);
}

/**
 * Create an empty node at a canvas position and open it for editing. Esc before anything
 * was typed takes the node back (no empty leftovers, no undo step).
 * @param {{ x: number, y: number }} at - canvas coords
 * @returns {string|null}
 */
export function createNodeAndEdit(at) {
    const id = createNode({ label: '', text: '', categoryId: null, x: at.x, y: at.y });
    if (id) openNodeEditor(id, { createdBy: state.lastAction });
    return id;
}

function canvasItems(at, fit) {
    const hiddenCount = countRestorableStoryNodes(); // only those whose story item still exists
    const countSuffix = hiddenCount ? ` (${hiddenCount})` : '';
    return [
        { label: 'Create node here', hint: 'dbl-click', run: () => createNodeAndEdit(at) },
        { label: 'New category…', run: () => openCategoryDialog() },
        { separator: true },
        {
            label: `Restore hidden story nodes${countSuffix}`,
            disabled: !hiddenCount,
            title: 'Bring back story entries / locations / acts you deleted from the graph',
            run: restoreHiddenStoryNodes,
        },
        { label: 'Fit view', run: fit },
    ];
}

function nodeItems(id) {
    const node = getNode(state.memoryGraph, id);
    const links = countNodeEdges(state.memoryGraph, id);
    const del = { label: 'Delete node', danger: true, run: () => removeNode(id) };
    if (links) del.confirm = `Click again: delete + ${links} link${links === 1 ? '' : 's'}`;
    return [
        { heading: node?.label || '(unnamed)' },
        { label: 'Edit…', hint: 'dbl-click', run: () => openNodeEditor(id) },
        { label: 'Set category', submenu: () => categoryItems(id, node?.categoryId ?? null) },
        { label: 'Link from here', hint: 'Shift+drag', run: () => startLinkMode(id) },
        { separator: true },
        del,
    ];
}

function categoryItems(nodeId, current) {
    return [
        ...state.memoryGraph.categories.map(c => ({
            label: c.name, color: c.color, checked: c.id === current, run: () => setNodeCategory(nodeId, c.id),
        })),
        { separator: true },
        { label: '＋ New category…', run: () => openCategoryDialog(cat => { if (cat) setNodeCategory(nodeId, cat.id); }) },
        { label: 'None', checked: current === null, run: () => setNodeCategory(nodeId, null) },
    ];
}

function edgeItems(id) {
    const edge = state.memoryGraph.edges.find(e => e.id === id);
    return [
        { heading: edge?.label ? `“${edge.label}”` : 'Relationship' },
        { label: 'Edit label…', run: () => openEdgePopover(id, 'edit') },
        { label: 'Remove relationship', danger: true, run: () => removeEdge(id) },
    ];
}

/** Host DOM coords → stage coords (the host fills the stage, but be exact). */
function _hostToStage(dom) {
    const s = getSession();
    const h = s.host.getBoundingClientRect();
    const st = s.stage.getBoundingClientRect();
    return { x: dom.x + h.left - st.left, y: dom.y + h.top - st.top };
}
