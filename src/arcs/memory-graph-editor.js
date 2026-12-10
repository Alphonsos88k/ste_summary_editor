/**
 * @module memory-graph-editor
 * @description Compact inline editor that floats above a Memory Graph node
 * (double-click, or "Edit…" in the node's context menu).
 *
 * Markup: templates/partials/arcs/memory-graph-editor.html — name input, text area and a
 * category select ("None", every category, "New category…").
 * Keys: Enter in the name saves · Ctrl/Cmd+Enter in the text saves · Esc cancels (and
 * takes back a node that was just created by double-click and is still empty).
 * Clicking anywhere outside saves. Follows its node while the graph moves.
 * While "＋ New category…" is open the editor waits: saving meanwhile keeps the previous
 * category, and the new one is applied to the node once the dialog creates it.
 */

import { state } from '../core/state.js';
import { fillTemplate } from '../core/template-loader.js';
import { escHtml, escAttr } from '../core/utils.js';
import { getNode, getCategory } from './memory-graph-model.js';
import { describeRef } from './memory-graph-style.js';
import { editNode, setNodeCategory } from './memory-graph-commands.js';
import { discardCreatedNode } from './memory-graph-edits.js';
import { openCategoryDialog } from './memory-graph-category-dialog.js';
import { getSession, tpl, htmlToElement, pushEscape, placeInStage } from './memory-graph-session.js';

const NEW_CAT = '__new__';
const NO_CAT = '';
const GAP_ABOVE_NODE = 26;

/** @type {{ el: HTMLElement, nodeId: string, finish: (save: boolean) => void, paused: boolean, saved?: boolean } | null} */
let _ed = null;

/** @returns {boolean} */
export const isNodeEditorOpen = () => !!_ed;

/**
 * Open the editor over a node (an editor already open is saved first).
 * @param {string} nodeId
 * @param {{ createdBy?: any }} [opts] - `createdBy`: the undo action that just created this
 *        node; Esc on a still-empty node then removes it again
 */
export function openNodeEditor(nodeId, { createdBy = null } = {}) {
    _ed?.finish(true);
    const s = getSession();
    const node = getNode(state.memoryGraph, nodeId);
    if (!s || !node) return;
    const cat = getCategory(state.memoryGraph, node.categoryId);
    const el = htmlToElement(fillTemplate(tpl('MEMORY_GRAPH_EDITOR'), {
        color: escAttr(cat?.color ?? '#75715e'),
        caption: escHtml(node.ref ? `Edit · ${describeRef(node.ref)}` : 'Edit node'),
    }));
    s.stage.appendChild(el);
    const label = /** @type {HTMLInputElement} */ (el.querySelector('.se-mg-editor-label'));
    const text  = /** @type {HTMLTextAreaElement} */ (el.querySelector('.se-mg-editor-text'));
    const select = /** @type {HTMLSelectElement} */ (el.querySelector('.se-mg-editor-cat'));
    label.value = node.label;
    text.value = node.text;
    _fillCategorySelect(select, node.categoryId);

    let done = false;
    let popEsc = () => {};
    const finish = (save) => {
        if (done) return;
        done = true;
        popEsc();
        el.remove();
        ed.saved = save;
        if (_ed === ed) _ed = null;
        if (save) editNode(nodeId, { label: label.value.trim(), text: text.value.replace(/\s+$/, ''), categoryId: _chosenCategory(select) });
        else if (createdBy) _discardIfStillEmpty(nodeId, createdBy);
    };
    const ed = { el, nodeId, finish, paused: false, saved: false };
    _ed = ed;
    popEsc = pushEscape(() => finish(false));

    _bindKeys(label, text, finish);
    select.addEventListener('change', () => _onCategoryChange(select, label));
    el.querySelector('.se-mg-editor-save').addEventListener('click', () => finish(true));
    el.addEventListener('focusout', () => setTimeout(() => _saveIfFocusLeft(el, finish), 0));
    el.addEventListener('pointerdown', e => e.stopPropagation()); // no canvas drag from inside
    el.addEventListener('contextmenu', e => e.stopPropagation());

    repositionNodeEditor();
    const focusTarget = node.label ? text : label;
    focusTarget.focus();
    if (focusTarget === label) label.select();
}

/** Close without saving. */
export function closeNodeEditor() {
    _ed?.finish(false);
    _ed = null;
}

/** Close and keep what was typed (graph destroy / view switch). */
export function flushNodeEditor() {
    _ed?.finish(true);
    _ed = null;
}

/** Keep the editor above its node (below when there's no room) and inside the stage. */
export function repositionNodeEditor() {
    const s = getSession();
    if (!_ed || !s) return;
    const pos = s.net.getPositions([_ed.nodeId])[_ed.nodeId];
    if (!pos) { closeNodeEditor(); return; }
    const dom = s.net.canvasToDOM(pos);
    const { el } = _ed;
    let top = dom.y - el.offsetHeight - GAP_ABOVE_NODE;
    if (top < 4) top = dom.y + GAP_ABOVE_NODE;
    placeInStage(el, dom.x - el.offsetWidth / 2, top);
}

function _bindKeys(label, text, finish) {
    label.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    });
    text.addEventListener('keydown', e => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); finish(true); }
    });
}

/** The select's category; while "＋ New category…" is pending, the one picked before it. */
function _chosenCategory(select) {
    const value = select.value === NEW_CAT ? (select.dataset.prev ?? NO_CAT) : select.value;
    return value || null;
}

/** Esc right after double-click creation: no name, no text, no links → take the node back. */
function _discardIfStillEmpty(nodeId, createdBy) {
    const node = getNode(state.memoryGraph, nodeId);
    if (!node || node.label || node.text) return;
    if (state.memoryGraph.edges.some(e => e.from === nodeId || e.to === nodeId)) return;
    discardCreatedNode(nodeId, createdBy);
}

function _saveIfFocusLeft(el, finish) {
    if (!_ed || _ed.el !== el || _ed.paused) return;
    if (el.contains(document.activeElement)) return;
    finish(true);
}

/** Options are built with the DOM API (plain text, no HTML strings). */
function _fillCategorySelect(select, currentId) {
    select.replaceChildren(new Option('— no category —', NO_CAT));
    for (const c of state.memoryGraph.categories) select.add(new Option(c.name, c.id));
    select.add(new Option('＋ New category…', NEW_CAT));
    select.value = currentId ?? NO_CAT;
    select.dataset.prev = select.value;
}

function _onCategoryChange(select, label) {
    if (select.value !== NEW_CAT) {
        select.dataset.prev = select.value;
        _ed?.el.style.setProperty('--mg-c', getCategory(state.memoryGraph, select.value)?.color ?? '#75715e');
        return;
    }
    if (!_ed) return;
    const previous = select.dataset.prev ?? NO_CAT;
    const ed = _ed;
    ed.paused = true; // focus moves into the dialog — don't treat that as "clicked outside"
    openCategoryDialog(created => {
        ed.paused = false;
        if (_ed !== ed) { // the editor was closed meanwhile: a saved node still gets the new category
            if (created && ed.saved) setNodeCategory(ed.nodeId, created.id);
            return;
        }
        _fillCategorySelect(select, created ? created.id : previous);
        if (created) ed.el.style.setProperty('--mg-c', created.color);
        label.focus();
    });
}
