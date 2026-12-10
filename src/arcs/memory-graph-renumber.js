/**
 * @module memory-graph-renumber
 * @description Keeps the Memory Graph's entry story nodes on the right entry when entries
 * are renumbered or deleted. Every path that changes entry numbers calls one of these
 * (shiftEntriesUp, new entry, move, swap, merge, merge range, delete, remove file, ingest
 * split, chat-file apply). Quiet: no undo step of its own — entry undo puts the refs back
 * through snapshotState/restoreSnapshot (or the inverse remap in reorder.js).
 * Rules for deleted entries: see `remapEntryRefs` in memory-graph-sync.js.
 */

import { state } from '../core/state.js';
import { remapEntryRefs } from './memory-graph-sync.js';
import { scheduleGraphSave } from './memory-graph-store.js';

/**
 * @param {Map<number, number> | ((oldNum: number) => number) | null} mapping - old → new
 * @param {Iterable<number>} [removed] - old numbers of deleted entries
 * @returns {boolean} whether the graph changed
 */
export function remapGraphEntries(mapping, removed = []) {
    const next = remapEntryRefs(state.memoryGraph, mapping, removed);
    if (next === state.memoryGraph) return false;
    state.memoryGraph = next;
    scheduleGraphSave();
    return true;
}

/** Entries strictly above `aboveNum` move by `count` (negative = down). */
export function shiftGraphEntries(aboveNum, count) {
    return remapGraphEntries(n => (n > aboveNum ? n + count : n));
}

/** @param {Iterable<number>} nums - deleted entry numbers */
export function dropGraphEntries(nums) {
    return remapGraphEntries(null, nums);
}

/** Entries `a` and `b` trade numbers. */
export function swapGraphEntries(a, b) {
    return remapGraphEntries(new Map([[a, b], [b, a]]));
}
