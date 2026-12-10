/**
 * @module memory-graph-edits
 * @description The only place that writes `state.memoryGraph` for user edits.
 *
 * - `commitGraph()` — a user edit: remembers the previous GRAPH only (never the rest of the
 *   app state, so a graph undo can't revert entry edits), sets a single-level undo via
 *   `state.lastAction` + `updateUndoButton()`, schedules the per-character save and refreshes.
 *   `{ amend: true }` folds the change into the previous graph commit's undo (e.g. the
 *   relationship label typed right after drawing the link → one undo removes both).
 * - `saveGraphQuietly()` — layout positions and story sync: saved, never undoable
 *   (dragging nodes around must not flood or replace the undo slot).
 * Saving goes to memory-graph-store.js (its own per-character file), never persistState().
 */

import { state } from '../core/state.js';
import { updateUndoButton } from '../table/table.js';
import { scheduleGraphSave, setGraphLoadedHandler } from './memory-graph-store.js';
import { deleteNode } from './memory-graph-model.js';

/** Graph refresher registered by memory-graph.js while mounted. */
let _refresh = () => {};
/** @type {{ prev: any, action: any, before: any } | null} Last graph commit (amend; `before` = the undo slot it replaced). */
let _last = null;

/** @param {(() => void) | null} fn */
export function setGraphRefresher(fn) {
    _refresh = fn || (() => {});
}

/** Another character's graph was loaded: drop the graph undo (it belongs to the old one). */
setGraphLoadedHandler(() => {
    if (_last && state.lastAction === _last.action) {
        state.lastAction = null;
        updateUndoButton();
    }
    _last = null;
    _refresh();
});

/**
 * Commit a user edit to the graph.
 * @param {string} description - shown on the undo button
 * @param {any} next - new graph from a memory-graph-model.js mutator
 * @param {{ amend?: boolean, refresh?: boolean }} [opts]
 * @returns {boolean} false when `next` is the current graph (no-op)
 */
export function commitGraph(description, next, { amend = false, refresh = true } = {}) {
    if (!next || next === state.memoryGraph) return false;
    const canAmend = amend && _last && state.lastAction === _last.action;
    const prev = canAmend ? _last.prev : state.memoryGraph;
    const before = canAmend ? _last.before : state.lastAction;
    state.memoryGraph = next;
    const action = {
        description: canAmend ? `${_last.action.description} + ${description.toLowerCase()}` : description,
        undo: () => {
            state.memoryGraph = prev;
            if (_last?.action === action) _last = null;
            scheduleGraphSave();
            _refresh();
            updateUndoButton();
        },
    };
    state.lastAction = action;
    _last = { prev, action, before };
    scheduleGraphSave();
    updateUndoButton();
    if (refresh) _refresh();
    return true;
}

/**
 * Save a graph change without an undo step (positions, story sync).
 * @param {any} next
 * @returns {boolean} whether anything changed
 */
export function saveGraphQuietly(next) {
    if (!next || next === state.memoryGraph) return false;
    state.memoryGraph = next;
    scheduleGraphSave();
    return true;
}

/**
 * Take back the creation of a still-empty node (double-click, then Esc) without leaving an
 * undo step behind. Only works while that creation is still the last undoable action.
 * @param {string} nodeId
 * @param {any} createAction - `state.lastAction` right after the node was created
 * @returns {boolean} whether the node was removed
 */
export function discardCreatedNode(nodeId, createAction) {
    if (!createAction || state.lastAction !== createAction) return false;
    const next = deleteNode(state.memoryGraph, nodeId);
    if (next === state.memoryGraph) return false;
    state.memoryGraph = next;
    state.lastAction = _last?.action === createAction ? _last.before : null; // the undo slot from before the creation
    _last = null;
    scheduleGraphSave();
    updateUndoButton();
    _refresh();
    return true;
}
