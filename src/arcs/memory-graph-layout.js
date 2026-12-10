/**
 * @module memory-graph-layout
 * @description Positions, physics and the persisted user layout of the Memory Graph.
 *
 * - Nodes with saved x/y are placed exactly there; physics stays off so the user's
 *   hand-made layout is never scrambled.
 * - Nodes without a position (new story nodes, a category shown for the first time) spawn
 *   near the centre and a short forceAtlas2 run settles ONLY them: positioned nodes are
 *   pinned (`fixed`) meanwhile. A first open with no saved layout is the full "burst".
 * - "Explode" deliberately scatters everything from the centre and re-runs physics.
 * - Positions are saved quietly (no undo) after drags and when a run settles.
 */

import { state } from '../core/state.js';
import { moveNodes } from './memory-graph-model.js';
import { saveGraphQuietly } from './memory-graph-edits.js';
import { getSession } from './memory-graph-session.js';

const SPAWN_RADIUS = 30;
const SAVE_DELAY_MS = 400;
const SETTLE_TIMEOUT_MS = 9000;

let _physicsOn = false;
let _settling = false;
let _saveTimer = 0;
let _settleTimer = 0;
/** @type {(on: boolean) => void} */
let _onPhysicsChange = () => {};

/** Reset module state for a fresh mount. @param {(on: boolean) => void} onPhysicsChange */
export function initLayout(onPhysicsChange) {
    _physicsOn = false;
    _settling = false;
    _onPhysicsChange = onPhysicsChange;
}

/** Stop timers and write any pending positions (called before destroy). */
export function teardownLayout() {
    flushPositions();
    clearTimeout(_settleTimer);
    _settling = false;
    _onPhysicsChange = () => {};
}

/** @param {any} n - model node @returns {boolean} */
export const hasPosition = n => Number.isFinite(n.x) && Number.isFinite(n.y);

/** Random point near (cx, cy). */
export function spawnNear(cx = 0, cy = 0, radius = SPAWN_RADIUS) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * radius;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
}

/**
 * Give vis items their starting positions: saved x/y, else a spawn near the view centre.
 * @param {any[]} visNodes
 * @param {Map<string, any>} modelById
 * @returns {{ items: any[], unplaced: string[] }}
 */
export function placeItems(visNodes, modelById) {
    const s = getSession();
    const centre = s ? s.net.getViewPosition() : { x: 0, y: 0 };
    const spread = SPAWN_RADIUS + Math.sqrt(visNodes.length) * 6;
    const unplaced = [];
    const items = visNodes.map(v => {
        const m = modelById.get(v.id);
        if (m && hasPosition(m)) return { ...v, x: m.x, y: m.y };
        unplaced.push(v.id);
        return { ...v, ...spawnNear(centre.x, centre.y, spread) };
    });
    return { items, unplaced };
}

/**
 * Let physics settle the given nodes while every other node stays pinned.
 * @param {string[]} ids
 */
export function settleNodes(ids) {
    const s = getSession();
    if (!s || !ids.length) return;
    const free = new Set(ids);
    const pinned = s.nodes.getIds().filter(id => !free.has(id));
    if (pinned.length) s.nodes.update(pinned.map(id => ({ id, fixed: { x: true, y: true } })));
    _runPhysics(() => {
        if (pinned.length) s.nodes.update(pinned.map(id => ({ id, fixed: false })));
    });
}

/** Scatter every visible node from the centre and let physics blow them apart. */
export function explode() {
    const s = getSession();
    if (!s) return;
    for (const id of s.nodes.getIds()) {
        const p = spawnNear();
        s.net.moveNode(id, p.x, p.y);
    }
    s.net.moveTo({ position: { x: 0, y: 0 }, scale: 1, animation: false });
    _physicsOn = true;
    _onPhysicsChange(true);
    _runPhysics(null);
}

/** Toolbar Physics toggle. @param {boolean} on */
export function setPhysics(on) {
    const s = getSession();
    _physicsOn = on;
    if (!s) return;
    if (!_settling) s.net.setOptions({ physics: { enabled: on } });
    if (!on) schedulePositionSave();
}

/** @returns {boolean} */
export const isPhysicsOn = () => _physicsOn;

function _runPhysics(afterSettle) {
    const s = getSession();
    _settling = true;
    s.net.setOptions({ physics: { enabled: true } });
    s.net.startSimulation();
    let done = false;
    const finish = () => {
        if (done || getSession() !== s) return;
        done = true;
        clearTimeout(_settleTimer);
        _settling = false;
        afterSettle?.();
        s.net.setOptions({ physics: { enabled: _physicsOn } });
        flushPositions();
    };
    s.net.once('stabilized', finish);
    clearTimeout(_settleTimer);
    _settleTimer = setTimeout(finish, SETTLE_TIMEOUT_MS);
}

/** Debounced quiet save of every visible node's position. */
export function schedulePositionSave() {
    clearTimeout(_saveTimer);
    _saveTimer = setTimeout(flushPositions, SAVE_DELAY_MS);
}

/** Save positions now (no undo step). */
export function flushPositions() {
    clearTimeout(_saveTimer);
    const s = getSession();
    if (!s) return;
    saveGraphQuietly(moveNodes(state.memoryGraph, s.net.getPositions()));
}
