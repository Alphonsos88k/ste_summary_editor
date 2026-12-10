/**
 * @module memory-graph-edits
 * @description Applies Memory Graph inline edits to the user's ingested data.
 *
 * - Location node → rename `location` on every entry that had it (merging into an
 *   existing location when the new name matches one).
 * - Act node      → rename the act.
 * - Entry node    → replace the entry's content (marked as modified).
 *
 * Every edit takes a `snapshotState()` first and registers a single-level undo via
 * `state.lastAction` (the same pattern as act rename / Clear Acts in arcs.js), then
 * persists and refreshes the table, act panel, filters, minimap and the graph itself.
 */

import { state, persistState, snapshotState, restoreSnapshot } from '../core/state.js';
import { renderTable, updateUndoButton } from '../table/table.js';
import { renderActPanel, updateFilterDropdown, updateBulkActDropdown, buildMinimapOverlay } from './arcs.js';
import { planLocationRename, locationNodeId } from './memory-graph-data.js';

/**
 * @typedef {{ description: string, apply: () => void, carry?: Object<string, string>, undoCarry?: Object<string, string> }} EditPlan
 * `carry` / `undoCarry` map newNodeId → oldNodeId so a renamed node keeps its place on screen
 * after the edit / after undoing it.
 */

/** Edit planners per node kind. Each returns null when the edit changes nothing. */
const PLANNERS = {
    location: planLocation,
    act:      planAct,
    entry:    planEntry,
};

/**
 * Apply an inline edit coming from the graph.
 * @param {any} node - Semantic node from memory-graph-data.js
 * @param {string} text - Raw text from the inline editor
 * @param {(carry?: Object<string, string>) => void} refreshGraph - Patches the graph in place
 * @returns {boolean} Whether anything changed.
 */
export function applyMemoryGraphEdit(node, text, refreshGraph) {
    const plan = PLANNERS[node.kind]?.(node, text);
    if (!plan) return false;

    const snap = snapshotState();
    plan.apply();
    const carry     = plan.carry ?? {};
    const undoCarry = plan.undoCarry ?? {};
    state.lastAction = {
        description: plan.description,
        undo: () => {
            restoreSnapshot(snap);
            _refreshAfterEdit(refreshGraph, undoCarry);
            updateUndoButton();
        },
    };
    _refreshAfterEdit(refreshGraph, carry);
    updateUndoButton();
    return true;
}

/** @returns {EditPlan|null} */
function planLocation(node, text) {
    const plan = planLocationRename(state.entries.values(), node.ref, text);
    if (!plan) return null;
    const verb = plan.merged ? 'Merge location' : 'Rename location';
    const newId = locationNodeId(plan.newKey);
    return {
        description: `${verb} "${node.label}" → "${plan.name}" (${plan.nums.length} entr${plan.nums.length === 1 ? 'y' : 'ies'})`,
        apply: () => {
            for (const num of plan.nums) {
                const entry = state.entries.get(num);
                if (entry) entry.location = plan.name;
            }
        },
        // A merge lands on an existing node, so only a plain rename carries the position over
        carry:     newId === node.id || plan.merged ? {} : { [newId]: node.id },
        undoCarry: newId === node.id ? {} : { [node.id]: newId },
    };
}

/** @returns {EditPlan|null} */
function planAct(node, text) {
    const act  = state.acts.get(node.ref);
    const name = text.trim();
    if (!act || !name || name === act.name) return null;
    const oldName = act.name;
    return {
        description: `Rename act "${oldName}" → "${name}"`,
        apply: () => { act.name = name; },
    };
}

/** @returns {EditPlan|null} */
function planEntry(node, text) {
    const entry   = state.entries.get(node.ref);
    const content = text.replace(/\s+$/, '');
    if (!entry || !content.trim() || content === entry.content) return null;
    return {
        description: `Edit entry #${node.ref} content (Memory Graph)`,
        apply: () => {
            state.prevContent[entry.num] = entry.content; // feeds the Content Editor's "previous version"
            entry.content = content;
            state.modified.add(entry.num);
        },
    };
}

/** Persist, patch the graph (keeping positions), then refresh the rest of the UI. */
function _refreshAfterEdit(refreshGraph, carry) {
    persistState();
    refreshGraph(carry);
    renderTable();
    renderActPanel();
    updateFilterDropdown();
    updateBulkActDropdown();
    // Re-renders the minimap grid/legend; its timeline hook only re-syncs the graph (no-op diff)
    if ($('#se-minimap-overlay').hasClass('open')) buildMinimapOverlay();
}
