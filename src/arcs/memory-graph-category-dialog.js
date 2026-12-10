/**
 * @module memory-graph-category-dialog
 * @description Small non-modal "New category" panel for the Memory Graph: name, a row of
 * 12 neon swatches, a hex field and (when iro.js is loaded) the project's colour picker.
 * Duplicate names (case-insensitive) are rejected inline. Enter creates, Esc cancels.
 * The panel floats inside the graph stage and can be dragged by its header.
 *
 * Markup: templates/partials/arcs/memory-graph-category-dialog.html
 */

import { state } from '../core/state.js';
import { createCategory } from './memory-graph-commands.js';
import { openColorPicker, closeColorPicker } from './color-picker.js';
import { getSession, tpl, htmlToElement, pushEscape, placeInStage } from './memory-graph-session.js';

const HEX_RE = /^#[0-9a-f]{6}$/i;
const DEFAULT_COLOR = '#ff6ad5';

/** @type {{ finish: (cat: any|null) => void } | null} */
let _dlg = null;

/** @returns {boolean} */
export const isCategoryDialogOpen = () => !!_dlg;

/**
 * Open the dialog. `onDone` receives the created category, or null when cancelled.
 * @param {(category: any|null) => void} [onDone]
 */
export function openCategoryDialog(onDone = () => {}) {
    _dlg?.finish(null);
    const s = getSession();
    if (!s) { onDone(null); return; }
    const el = htmlToElement(tpl('MEMORY_GRAPH_CATEGORY_DIALOG'));
    s.stage.appendChild(el);
    placeInStage(el, (s.stage.clientWidth - el.offsetWidth) / 2, 40);

    const name = /** @type {HTMLInputElement} */ (el.querySelector('.se-mg-cat-name'));
    const hex  = /** @type {HTMLInputElement} */ (el.querySelector('.se-mg-cat-hex'));
    const error = el.querySelector('.se-mg-dialog-error');
    const pickerBtn = /** @type {HTMLElement} */ (el.querySelector('.se-mg-cat-picker'));
    if (typeof iro === 'undefined') pickerBtn.hidden = true;

    let popEsc = () => {};
    const finish = (cat) => {
        if (_dlg?.finish !== finish) return;
        _dlg = null;
        popEsc();
        closeColorPicker();
        el.remove();
        onDone(cat);
    };
    _dlg = { finish };
    popEsc = pushEscape(() => finish(null));

    const setColor = (c) => _setColor(el, hex, c);
    const create = () => _tryCreate(name, hex, error, finish);
    setColor(DEFAULT_COLOR);

    el.addEventListener('click', e => {
        const t = /** @type {HTMLElement} */ (e.target);
        const sw = /** @type {HTMLElement} */ (t.closest('.se-mg-swatch'));
        if (sw) setColor(sw.dataset.color);
        const act = /** @type {HTMLElement} */ (t.closest('[data-mg-cat]'))?.dataset.mgCat;
        if (act === 'cancel') finish(null);
        if (act === 'create') create();
    });
    pickerBtn.addEventListener('click', () => openColorPicker(pickerBtn, _validHex(hex.value), /** @type {any} */ ('se-mg-category'), setColor));
    hex.addEventListener('input', () => { if (HEX_RE.test(hex.value.trim())) _setColor(el, null, hex.value.trim()); });
    name.addEventListener('input', () => { error.textContent = ''; });
    for (const input of [name, hex]) {
        input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); create(); } });
    }
    el.addEventListener('pointerdown', e => e.stopPropagation());
    _makeStageDraggable(el, el.querySelector('.se-mg-dialog-head'));
    name.focus();
}

function _validHex(v) {
    const t = String(v ?? '').trim();
    return HEX_RE.test(t) ? t.toLowerCase() : DEFAULT_COLOR;
}

/** Update preview, swatch highlight and (optionally) the hex field. */
function _setColor(el, hexInput, color) {
    const c = _validHex(color);
    el.style.setProperty('--mg-c', c);
    if (hexInput) hexInput.value = c;
    for (const sw of el.querySelectorAll('.se-mg-swatch')) {
        sw.classList.toggle('se-mg-on', /** @type {HTMLElement} */ (sw).dataset.color === c);
    }
}

function _tryCreate(name, hex, error, finish) {
    const clean = name.value.trim();
    if (!clean) { error.textContent = 'Give the category a name.'; name.focus(); return; }
    if (state.memoryGraph.categories.some(c => c.name.toLowerCase() === clean.toLowerCase())) {
        error.textContent = `"${clean}" already exists.`;
        name.select();
        return;
    }
    finish(createCategory(clean, _validHex(hex.value)));
}

/** Drag by the header, kept inside the stage (absolute positioning, stage coords). */
function _makeStageDraggable(el, handle) {
    let start = null;
    handle.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return;
        start = { x: e.clientX, y: e.clientY, left: el.offsetLeft, top: el.offsetTop };
        handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener('pointermove', e => {
        if (!start || !handle.hasPointerCapture(e.pointerId)) return;
        placeInStage(el, start.left + e.clientX - start.x, start.top + e.clientY - start.y);
    });
    handle.addEventListener('pointerup', () => { start = null; });
}

/** Close the dialog as cancelled (graph destroy). */
export function closeCategoryDialog() {
    _dlg?.finish(null);
}
