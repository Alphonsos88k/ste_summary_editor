/**
 * @module memory-graph-reset
 * @description The toolbar's red "Reset" button. The confirm dialog has an "Only nodes I made"
 * toggle:
 * - off (full reset): back up the old graph as the character's `.bak.json`, then replace it
 *   with fresh story nodes only;
 * - on: remove just the hand-made nodes and the links touching them.
 * Entries are never touched; one graph undo restores the old graph either way.
 */

import { state } from '../core/state.js';
import { seConfirmToggle } from '../core/dialogs.js';
import { describeGraph } from './memory-graph-schema.js';
import { removeManualNodes } from './memory-graph-model.js';
import { resetGraphToStory, resetManualNodes } from './memory-graph-commands.js';
import { backupGraph, getGraphOwner } from './memory-graph-store.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * Confirmation text, e.g. "Delete 34 nodes, 21 links and 3 custom categories for Seraphina?
 * Entries are not affected." With `onlyMine`, only hand-made nodes and their links are counted.
 * @param {any} graph
 * @param {string} ownerName
 * @param {boolean} [onlyMine]
 */
export function resetMessage(graph, ownerName, onlyMine = false) {
    const who = ownerName || 'this session';
    const backup = ownerName ? ' A backup file is saved first; Undo also brings it back.' : ' Undo brings it back.';
    if (onlyMine) {
        const d = describeGraph(graph);
        const lostLinks = d.edges - removeManualNodes(graph).edges.length;
        return `Delete the ${plural(d.manualNodes, 'node', 'nodes')} you made and their ${plural(lostLinks, 'link', 'links')} for ${who}? `
            + 'Story nodes (entries, locations, acts), their links and your categories stay. Undo brings it back.';
    }
    const d = describeGraph(graph);
    const parts = `${plural(d.nodes, 'node', 'nodes')}, ${plural(d.edges, 'link', 'links')} and ${plural(d.customCategories, 'custom category', 'custom categories')}`;
    return `Delete ${parts} for ${who}? Entries are not affected.${backup}`;
}

/** @returns {Promise<boolean>} true when the graph was reset */
export async function confirmAndResetGraph() {
    const old = state.memoryGraph;
    const name = getGraphOwner()?.name ?? '';
    const { ok, checked } = await seConfirmToggle(resetMessage(old, name), {
        title: 'Reset Memory Graph', danger: true, okLabel: 'Reset',
        toggle: { label: 'Only nodes I made', message: mine => resetMessage(old, name, mine) },
    });
    if (!ok || state.memoryGraph !== old) return false; // changed while the dialog was open → ask again
    if (checked) return resetManualNodes();
    backupGraph(old);
    return resetGraphToStory();
}
