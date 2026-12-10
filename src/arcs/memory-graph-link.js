/**
 * @module memory-graph-link
 * @description The two ways to draw a relationship by hand:
 *
 * 1. **Shift + drag** from a node and release on another node. The source node must not
 *    move at all, so three guards stack up: (a) while Shift is held, vis node/view dragging
 *    is switched off; (b) a capture-phase pointerdown / mousedown / touchstart on the vis
 *    host swallows the press (stopImmediatePropagation) before vis/Hammer can see it;
 *    (c) the source's start position is pinned and put back if anything nudges it.
 *    Our own window pointermove/up then track the gesture. Plain drag (no Shift) still
 *    moves nodes as usual.
 * 2. **Link mode** ("Link from here" in the node menu): a hint banner appears, the next
 *    click on a node links to it; Esc or a click on empty canvas cancels.
 *
 * Both draw a live dashed preview line on the vis canvas (`drawLinkPreview`, called from
 * the network's `afterDrawing`) and call `onLink(from, to)` on success. Releasing on /
 * clicking the source node itself does nothing (no self-loops); in link mode the banner
 * gives a short "pick a different node" nudge.
 */

import { getSession, hostPoint, pushEscape } from './memory-graph-session.js';

const PREVIEW_COLOR = '#a6e22e';
const NUDGE_MS = 1400;

/** @type {{ from: string, pointer: {x:number,y:number}|null, target: string|null, mode: 'drag'|'click', popEsc: () => void, pin?: {x:number,y:number}|null } | null} */
let _link = null;
/** @type {(from: string, to: string) => void} */
let _onLink = () => {};
let _detach = () => {};
/** Whether vis node/view dragging is currently allowed (off while Shift is held / linking). */
let _visDrag = true;

/** @returns {boolean} */
export const isLinking = () => !!_link;

/**
 * Wire Shift+drag linking on the host. Call once per mount.
 * @param {(from: string, to: string) => void} onLink
 */
export function bindLinkGestures(onLink) {
    const s = getSession();
    _onLink = onLink;
    const down = (e) => _onPointerDown(e);
    const move = (e) => _onPointerMove(e);
    const legacyDown = (e) => _swallowLegacyPress(e);
    const keys = (e) => _onShiftKey(e);
    const blur = () => _syncVisDrag(false);
    _visDrag = true;
    s.host.addEventListener('pointerdown', down, true);
    s.host.addEventListener('mousedown', legacyDown, true);
    s.host.addEventListener('touchstart', legacyDown, { capture: true, passive: false });
    s.host.addEventListener('pointermove', move);
    window.addEventListener('keydown', keys, true);
    window.addEventListener('keyup', keys, true);
    window.addEventListener('blur', blur);
    _detach = () => {
        s.host.removeEventListener('pointerdown', down, true);
        s.host.removeEventListener('mousedown', legacyDown, true);
        s.host.removeEventListener('touchstart', legacyDown, { capture: true });
        s.host.removeEventListener('pointermove', move);
        window.removeEventListener('keydown', keys, true);
        window.removeEventListener('keyup', keys, true);
        window.removeEventListener('blur', blur);
    };
}

export function unbindLinkGestures() {
    cancelLink();
    _setVisDrag(true);
    _detach();
    _detach = () => {};
    _onLink = () => {};
}

/** Enter click-to-link mode from a node (context menu "Link from here"). */
export function startLinkMode(fromId) {
    cancelLink();
    _link = { from: fromId, pointer: null, target: null, mode: 'click', popEsc: pushEscape(cancelLink) };
    _setBanner(true);
}

/**
 * vis `click` hook while in link mode.
 * @param {string|undefined} nodeId - clicked node, undefined for empty canvas
 * @returns {boolean} true when the click was consumed by link mode
 */
export function handleLinkClick(nodeId) {
    if (_link?.mode !== 'click') return false;
    const from = _link.from;
    if (nodeId === from) { _nudgeBanner(); return true; } // no self-loops: stay in link mode
    cancelLink();
    if (nodeId) _onLink(from, nodeId);
    return true;
}

export function cancelLink() {
    if (!_link) return;
    _link.popEsc();
    _link = null;
    _setBanner(false);
    window.removeEventListener('pointermove', _onDragMove);
    window.removeEventListener('pointerup', _onDragUp);
    window.removeEventListener('pointercancel', cancelLink);
    _syncVisDrag(false);
    getSession()?.net.redraw();
}

/**
 * Draw the dashed preview line (vis `afterDrawing`, canvas coordinates).
 * @param {CanvasRenderingContext2D} ctx
 */
export function drawLinkPreview(ctx) {
    const s = getSession();
    if (!_link?.pointer || !s) return;
    const a = s.net.getPositions([_link.from])[_link.from];
    if (!a) return;
    const b = _link.target ? s.net.getPositions([_link.target])[_link.target] : _link.pointer;
    ctx.save();
    ctx.strokeStyle = PREVIEW_COLOR;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.shadowColor = PREVIEW_COLOR;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    if (_link.target) {
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(b.x, b.y, 22, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.restore();
}

// ─── Internals ───────────────────────────────────────────────────────────────

/** Shift on → vis may not drag nodes or pan (set before the press ever reaches vis). */
function _onShiftKey(e) {
    if (e.key === 'Shift') _syncVisDrag(e.type === 'keydown');
}

/** @param {boolean} shiftHeld */
function _syncVisDrag(shiftHeld) {
    _setVisDrag(!shiftHeld && _link?.mode !== 'drag');
}

function _setVisDrag(on) {
    const s = getSession();
    if (!s || on === _visDrag) return;
    _visDrag = on;
    s.net.setOptions({ interaction: { dragNodes: on, dragView: on } });
}

function _onPointerDown(e) {
    const s = getSession();
    if (!s || !e.shiftKey || e.button !== 0) return;
    const from = s.net.getNodeAt(hostPoint(e));
    if (from === undefined) return;
    e.preventDefault();             // also suppresses the compatibility mousedown
    e.stopImmediatePropagation();   // vis/Hammer never see it → no node drag, no selection change
    cancelLink();
    const id = String(from);
    _link = { from: id, pointer: null, target: null, mode: 'drag', popEsc: pushEscape(cancelLink), pin: s.net.getPositions([id])[id] ?? null };
    _setVisDrag(false);
    _track(e);
    window.addEventListener('pointermove', _onDragMove);
    window.addEventListener('pointerup', _onDragUp);
    window.addEventListener('pointercancel', cancelLink);
}

/** Mouse/touch twins of a Shift press on a node must not reach vis either. */
function _swallowLegacyPress(e) {
    if (_link?.mode !== 'drag' && !e.shiftKey) return;
    if (_link?.mode !== 'drag' && getSession()?.net.getNodeAt(hostPoint(e.touches?.[0] ?? e)) === undefined) return;
    e.preventDefault();
    e.stopImmediatePropagation();
}

/** Put the source node back if anything moved it during the link drag. */
function _keepSourcePinned(s) {
    const pin = _link?.pin;
    if (!pin) return;
    const now = s.net.getPositions([_link.from])[_link.from];
    if (now && (now.x !== pin.x || now.y !== pin.y)) s.net.moveNode(_link.from, pin.x, pin.y);
}

/** Hover preview for click-to-link mode. */
function _onPointerMove(e) {
    if (_link?.mode === 'click') _track(e);
}

function _onDragMove(e) {
    if (_link?.mode === 'drag') _track(e);
}

function _onDragUp(e) {
    if (_link?.mode !== 'drag') return;
    _track(e);
    const { from, target } = _link;
    cancelLink();
    if (target && target !== from) _onLink(from, target);
}

/** Update the preview end point and the node under the pointer. */
function _track(e) {
    const s = getSession();
    if (!s || !_link) return;
    const dom = hostPoint(e);
    if (_link.mode === 'drag') _keepSourcePinned(s);
    _link.pointer = s.net.DOMtoCanvas(dom);
    const hit = s.net.getNodeAt(dom);
    _link.target = hit !== undefined && String(hit) !== _link.from ? String(hit) : null; // never the source
    s.net.redraw();
}

/** Subtle hint when the source node itself was clicked: "pick a different node". */
function _nudgeBanner() {
    const banner = getSession()?.root.querySelector('#se-mg-link-banner');
    if (!banner || banner.classList.contains('se-mg-banner-warn')) return;
    banner.classList.add('se-mg-banner-warn');
    setTimeout(() => banner.classList.remove('se-mg-banner-warn'), NUDGE_MS);
}

function _setBanner(on) {
    const banner = getSession()?.root.querySelector('#se-mg-link-banner');
    if (banner) /** @type {HTMLElement} */ (banner).hidden = !on;
}
