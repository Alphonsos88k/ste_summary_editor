/**
 * @module memory-graph-store
 * @description Per-character persistence of the Memory Graph (entries still reset on
 * refresh; the graph does not).
 *
 * - **Main copy:** a JSON file in SillyTavern's user files, written with
 *   `POST /api/files/upload` (base64) and read back from `/user/files/<name>`:
 *   `summary-editor-graph-<key>.json`. ST accepts only `[A-Za-z0-9_.-]` in upload names,
 *   so `<key>` is the character's avatar filename without extension, other characters
 *   replaced by `_` (plus a short hash of the original when anything had to change, so
 *   "My Char" and "My_Char" don't collide). Group chats use `group-<groupId>`.
 *   No character selected → the graph lives for the session only and is never saved.
 * - **Fast cache:** localForage `se-memory-graph:<key>` (its own key — the editor's
 *   STORAGE_KEY is wiped on every load). Both copies carry `savedAt`; load picks the newer
 *   one and falls back to whichever is readable.
 * - **Saving:** debounced after every graph commit / quiet position save. The key is
 *   captured when the graph is loaded and saves always go there. A character switch
 *   flushes the old character's pending save FIRST, then loads the new one; the same
 *   character (another chat) keeps the graph as it is.
 * - **Safety:** before a save replaces a server file that holds manual work (links or
 *   hand-made nodes) with a graph that holds none, the old content is uploaded as
 *   `summary-editor-graph-<key>.bak.json`. Reset always writes that backup.
 *
 * Every failure is non-fatal (one toastr warning per session at most). Without
 * SillyTavern (test harness) nothing is read or written.
 */

import { state, setGraphRefsRestoredListener } from '../core/state.js';
import { createEmptyGraph, normalizeGraph, hasManualContent } from './memory-graph-schema.js';

const FILE_PREFIX = 'summary-editor-graph-';
const CACHE_PREFIX = 'se-memory-graph:';
const SAVE_DELAY_MS = 1200;
const MAX_KEY_LENGTH = 80;
const KEEPALIVE_LIMIT = 60000;

/** @typedef {{ key: string, name: string }} GraphOwner */
/** @typedef {{ app: string, version: number, key: string, name: string, savedAt: number, graph: any }} GraphPayload */

/** @type {GraphOwner|null} whose graph is in state.memoryGraph (captured at load) */
let _owner = null;
let _timer = 0;
let _dirty = false;
let _loading = false;
let _loadToken = 0;
let _warned = false;
/** Uploads run one after another so an older save can never land last. */
let _chain = Promise.resolve();
/** @type {Map<string, any>} key → graph last known to be on the server (null = no file) */
const _serverCopy = new Map();
/** @type {() => void} */
let _onLoaded = () => {};

setGraphRefsRestoredListener(() => scheduleGraphSave());

// ─── Keys and names ──────────────────────────────────────────────────────────

function shortHash(text) {
    let h = 5381;
    for (const ch of text) h = Math.trunc((h * 33) ^ ch.codePointAt(0));
    return (h >>> 0).toString(36).slice(0, 6);
}

/**
 * One filename-safe key part. "Seraphina.png" → "Seraphina"; "Mónica Ríos.webp" →
 * "M_nica_R_os-<hash>".
 * @param {string} raw @param {{ stripExtension?: boolean }} [opts]
 */
export function sanitizeKeyPart(raw, { stripExtension = true } = {}) {
    const base = stripExtension ? String(raw ?? '').replace(/\.[^.]*$/, '') : String(raw ?? '');
    const clean = base.replaceAll(/[^A-Za-z0-9_-]/g, '_').replaceAll(/_+/g, '_').slice(0, MAX_KEY_LENGTH);
    return clean && clean === base ? clean : `${clean || 'x'}-${shortHash(base)}`;
}

/**
 * Whose graph the ST context points at.
 * @param {any} ctx - SillyTavern.getContext()
 * @returns {GraphOwner|null}
 */
export function graphOwnerFromContext(ctx) {
    if (!ctx) return null;
    const groupId = ctx.groupId;
    if (groupId !== undefined && groupId !== null && groupId !== '') {
        const group = (ctx.groups ?? []).find(g => String(g?.id) === String(groupId));
        return { key: `group-${sanitizeKeyPart(String(groupId), { stripExtension: false })}`, name: group?.name || 'this group' };
    }
    const char = ctx.characters?.[ctx.characterId];
    if (!char?.avatar) return null;
    return { key: sanitizeKeyPart(char.avatar), name: char.name || char.avatar };
}

/** @param {string} key @param {boolean} [backup] */
export const graphFileName = (key, backup = false) => `${FILE_PREFIX}${key}${backup ? '.bak' : ''}.json`;

/** @returns {GraphOwner|null} the character whose graph is loaded (null = session only) */
export const getGraphOwner = () => (_owner ? { ..._owner } : null);

/** @param {() => void} fn - runs after a load replaced state.memoryGraph */
export function setGraphLoadedHandler(fn) {
    _onLoaded = fn || (() => {});
}

function stContext() {
    try {
        return typeof SillyTavern === 'undefined' ? null : SillyTavern.getContext();
    } catch {
        return null;
    }
}

function currentOwner() {
    return graphOwnerFromContext(stContext());
}

function warnOnce(message, err) {
    console.warn(`[Summary Editor] ${message}`, err ?? '');
    if (_warned) return;
    _warned = true;
    try { if (typeof window !== 'undefined') window.toastr?.warning?.(message, 'Memory Graph'); } catch { /* no toastr */ }
}

// ─── Low-level I/O ───────────────────────────────────────────────────────────

/** @returns {GraphPayload} */
function makePayload(owner, graph) {
    return { app: 'summary-editor', version: 1, key: owner.key, name: owner.name, savedAt: Date.now(), graph };
}

const isPayload = p => !!p && typeof p === 'object' && Number.isFinite(p.savedAt) && p.graph && typeof p.graph === 'object';

function requestHeaders(json) {
    const headers = stContext()?.getRequestHeaders?.() ?? {};
    return json ? { ...headers, 'Content-Type': 'application/json' } : headers;
}

function textToBase64(text) {
    let binary = '';
    for (const byte of new TextEncoder().encode(text)) binary += String.fromCodePoint(byte);
    return btoa(binary);
}

/** @returns {Promise<{ ok: boolean, payload: GraphPayload|null }>} payload null = no file */
async function readServer(key) {
    try {
        const res = await fetch(`/user/files/${graphFileName(key)}`, { cache: 'no-store', headers: requestHeaders(false) });
        if (res.status === 404) return { ok: true, payload: null };
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = await res.json();
        return { ok: true, payload: isPayload(payload) ? payload : null };
    } catch (err) {
        warnOnce('Could not read the saved memory graph from SillyTavern; using the local copy.', err);
        return { ok: false, payload: null };
    }
}

/** @param {string} name @param {GraphPayload} payload */
async function uploadFile(name, payload) {
    const body = JSON.stringify({ name, data: textToBase64(JSON.stringify(payload)) });
    const res = await fetch('/api/files/upload', {
        method: 'POST', headers: requestHeaders(true), body, keepalive: body.length < KEEPALIVE_LIMIT,
    });
    if (!res.ok) throw new Error(`Upload of ${name} failed (HTTP ${res.status})`);
}

/** @returns {Promise<GraphPayload|null>} */
async function readCache(key) {
    try {
        if (typeof localforage === 'undefined') return null;
        const payload = await localforage.getItem(CACHE_PREFIX + key);
        return isPayload(payload) ? payload : null;
    } catch (err) {
        console.warn('[Summary Editor] Memory graph cache read failed', err);
        return null;
    }
}

async function writeCache(payload) {
    try {
        if (typeof localforage !== 'undefined') await localforage.setItem(CACHE_PREFIX + payload.key, payload);
    } catch (err) {
        console.warn('[Summary Editor] Memory graph cache write failed', err);
    }
}

/** Queue a server write behind earlier ones; failures warn once and never reject. */
function enqueue(task) {
    _chain = _chain.then(task).catch(err => warnOnce('Could not save the memory graph to SillyTavern (kept in this browser).', err));
    return _chain;
}

// ─── Saving ──────────────────────────────────────────────────────────────────

/** Debounced save of state.memoryGraph to the loaded character (no-op without one). */
export function scheduleGraphSave() {
    if (!_owner) return;
    _dirty = true;
    clearTimeout(_timer);
    _timer = setTimeout(() => { flushGraphSave(); }, SAVE_DELAY_MS);
}

/**
 * Write a pending save now. The graph and key are captured synchronously, so a character
 * switch right after this call can't redirect it.
 * @returns {Promise<void>}
 */
export function flushGraphSave() {
    clearTimeout(_timer);
    if (!_dirty || !_owner || _loading) return Promise.resolve();
    _dirty = false;
    const owner = { ..._owner };
    const graph = state.memoryGraph;
    const payload = makePayload(owner, graph);
    const cached = writeCache(payload);
    const uploaded = stContext() ? enqueue(() => uploadWithBackup(owner, graph, payload)) : Promise.resolve();
    return Promise.all([cached, uploaded]).then(() => {});
}

async function uploadWithBackup(owner, graph, payload) {
    const before = _serverCopy.get(owner.key);
    if (before && hasManualContent(before) && !hasManualContent(graph)) {
        await uploadFile(graphFileName(owner.key, true), makePayload(owner, before));
    }
    await uploadFile(graphFileName(owner.key), payload);
    _serverCopy.set(owner.key, graph);
}

/**
 * Upload `graph` as the loaded character's `.bak.json` (Reset does this first).
 * @param {any} graph
 * @returns {Promise<void>}
 */
export function backupGraph(graph) {
    if (!_owner || !graph?.nodes?.length || !stContext()) return Promise.resolve();
    const owner = { ..._owner };
    return enqueue(() => uploadFile(graphFileName(owner.key, true), makePayload(owner, graph)));
}

// ─── Loading ─────────────────────────────────────────────────────────────────

/** Newer of two payloads by savedAt (either may be null). */
export function pickNewer(a, b) {
    if (!a) return b ?? null;
    if (!b) return a;
    return b.savedAt > a.savedAt ? b : a;
}

function applyLoaded(graph) {
    _dirty = false;
    clearTimeout(_timer);
    state.memoryGraph = graph;
    try { _onLoaded(); } catch (err) { console.warn('[Summary Editor] Memory graph refresh failed', err); }
}

/**
 * Load the current character's graph (the newer of server file and cache).
 * @returns {Promise<void>}
 */
export async function loadGraphForCurrentCharacter() {
    const owner = currentOwner();
    const token = ++_loadToken;
    _owner = owner;
    if (!owner) { _loading = false; applyLoaded(createEmptyGraph()); return; }
    _loading = true;
    const [server, cache] = await Promise.all([readServer(owner.key), readCache(owner.key)]);
    if (token !== _loadToken) return;
    _loading = false;
    if (server.ok) _serverCopy.set(owner.key, server.payload ? normalizeGraph(server.payload.graph) : null);
    const best = pickNewer(server.payload, cache);
    applyLoaded(best ? normalizeGraph(best.graph) : createEmptyGraph());
    if (best && best === cache && best !== server.payload && server.ok) scheduleGraphSave(); // push the newer local copy up
    else if (best && best === server.payload && best !== cache) writeCache(best);
}

/**
 * CHAT_CHANGED: flush the old character's pending save, then load the new character's
 * graph. Same character (another chat) → nothing happens.
 * @returns {Promise<boolean>} true when another graph was loaded
 */
export async function handleCharacterChange() {
    const next = currentOwner();
    if ((next?.key ?? null) === (_owner?.key ?? null)) return false;
    flushGraphSave(); // captures the old key + graph synchronously; no need to wait for the upload
    await loadGraphForCurrentCharacter();
    return true;
}

/** First load + flush on page hide. Call once at startup. */
export function initGraphStore() {
    try { window.addEventListener('pagehide', () => { flushGraphSave(); }); } catch { /* no window */ }
    return loadGraphForCurrentCharacter();
}
