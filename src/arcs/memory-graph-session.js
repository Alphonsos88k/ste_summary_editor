/**
 * @module memory-graph-session
 * @description Shared runtime plumbing for the Memory Graph UI modules, so they don't
 * import each other in circles:
 * - the live session (`{ root, stage, host, net, nodes, edges }`), set while mounted
 * - preloaded templates (sync access after mount)
 * - an Escape stack: the topmost open sub-UI (menu, popover, editor, link mode…) gets Esc
 *   and the event is stopped before the document-level handler would close the editor modal
 * - small DOM helpers (pointer → host coords, clamped placement inside the stage)
 *
 * Everything here is ephemeral and cleared by `endSession()`.
 */

import { TEMPLATES } from '../core/constants.js';
import { loadTemplate } from '../core/template-loader.js';

/** @typedef {{ root: HTMLElement, stage: HTMLElement, host: HTMLElement, canvas: HTMLElement, net: any, nodes: any, edges: any }} MgSession */

const TEMPLATE_KEYS = [
    'MEMORY_GRAPH_EDITOR', 'MEMORY_GRAPH_MENU_ITEM', 'MEMORY_GRAPH_PILL',
    'MEMORY_GRAPH_EDGE_POPOVER', 'MEMORY_GRAPH_CATEGORY_DIALOG',
];

/** @type {MgSession|null} */
let _session = null;
/** @type {Object<string, string>} */
const _tpl = {};
/** @type {Array<() => void>} */
let _escStack = [];

/** @returns {MgSession|null} */
export function getSession() {
    return _session?.net ? _session : null;
}

/** @param {MgSession} s */
export function startSession(s) {
    _session = s;
    _escStack = [];
    window.addEventListener('keydown', _onEscape, true);
}

export function endSession() {
    window.removeEventListener('keydown', _onEscape, true);
    _escStack = [];
    _session = null;
}

/** Load every sub-UI template once so menus and popovers can open synchronously. */
export async function preloadMgTemplates() {
    await Promise.all(TEMPLATE_KEYS.map(async key => { _tpl[key] = await loadTemplate(TEMPLATES[key]); }));
}

/** @param {string} key - TEMPLATES key, e.g. 'MEMORY_GRAPH_PILL' */
export function tpl(key) {
    return _tpl[key] ?? '';
}

/** Parse one filled template into its first element. @returns {HTMLElement} */
export function htmlToElement(html) {
    const shell = document.createElement('div');
    shell.innerHTML = html.trim();
    return /** @type {HTMLElement} */ (shell.firstElementChild);
}

/**
 * Register an Escape handler (topmost wins). Returns the remover.
 * @param {() => void} handler
 * @returns {() => void}
 */
export function pushEscape(handler) {
    _escStack.push(handler);
    return () => { _escStack = _escStack.filter(h => h !== handler); };
}

function _onEscape(e) {
    if (e.key !== 'Escape' || !_escStack.length) return;
    // The editor modal is closed (or another ST panel has the keyboard): not our Esc
    if (!document.getElementById('se-modal-overlay')?.classList.contains('active')) return;
    e.preventDefault();
    e.stopPropagation(); // the document-level Escape handler would close the whole editor modal
    _escStack.at(-1)();
}

/** Pointer event → DOM coords relative to the vis host (what getNodeAt expects). */
export function hostPoint(e) {
    const r = _session.host.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
}

/**
 * Place an absolutely positioned element inside the stage, kept fully visible.
 * @param {HTMLElement} el
 * @param {number} left - desired left (stage coords)
 * @param {number} top - desired top (stage coords)
 */
export function placeInStage(el, left, top) {
    const stage = _session?.stage;
    if (!stage) return;
    const maxL = Math.max(4, stage.clientWidth - el.offsetWidth - 4);
    const maxT = Math.max(4, stage.clientHeight - el.offsetHeight - 4);
    el.style.left = `${Math.round(Math.min(Math.max(left, 4), maxL))}px`;
    el.style.top  = `${Math.round(Math.min(Math.max(top, 4), maxT))}px`;
}
