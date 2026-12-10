/**
 * @module memory-graph-menu
 * @description Floating dark/neon context menu for the Memory Graph (right-click and the
 * toolbar's category overflow). Items come from templates/partials/arcs/memory-graph-menu-item.html.
 *
 * Item spec:
 * `{ label, run?, hint?, color?, danger?, disabled?, checked?, confirm?, submenu?: () => items }`
 * plus `{ separator: true }` and `{ heading: 'Text' }` rows.
 * - `confirm` — first click swaps the label to this text, the second click runs it
 *   (a safe "are you sure" without a modal dialog).
 * - `submenu` — opens a child menu on hover / click (one level).
 *
 * Closes on outside pointerdown, Esc, wheel, or `closeMenu()` (vis drag / zoom).
 */

import { fillTemplate } from '../core/template-loader.js';
import { escHtml, escAttr } from '../core/utils.js';
import { getSession, tpl, htmlToElement, pushEscape, placeInStage } from './memory-graph-session.js';

/** @type {{ el: HTMLElement, sub: HTMLElement|null, popEsc: () => void } | null} */
let _menu = null;

/** @returns {boolean} */
export const isMenuOpen = () => !!_menu;

/**
 * Open a menu at stage coordinates (replaces any open menu).
 * @param {{ x: number, y: number }} at
 * @param {any[]} items
 */
export function openMenu(at, items) {
    closeMenu();
    const s = getSession();
    if (!s) return;
    const el = _buildMenu(items);
    s.stage.appendChild(el);
    placeInStage(el, at.x, at.y);
    _menu = { el, sub: null, popEsc: pushEscape(closeMenu) };
    document.addEventListener('pointerdown', _onOutside, true);
    document.addEventListener('wheel', _onOutside, { capture: true, passive: true });
}

export function closeMenu() {
    if (!_menu) return;
    _menu.popEsc();
    _menu.sub?.remove();
    _menu.el.remove();
    _menu = null;
    document.removeEventListener('pointerdown', _onOutside, true);
    document.removeEventListener('wheel', _onOutside, { capture: true });
}

/** Pointerdown or wheel outside the menu (scrolling a long menu itself is fine). */
function _onOutside(e) {
    if (!_menu) return;
    if (_menu.el.contains(e.target) || _menu.sub?.contains(e.target)) return;
    closeMenu();
}

/** @returns {HTMLElement} */
function _buildMenu(items, isSub = false) {
    const el = document.createElement('div');
    el.className = `se-mg-menu${isSub ? ' se-mg-menu-sub' : ''}`;
    el.setAttribute('role', 'menu');
    el.addEventListener('contextmenu', e => e.preventDefault());
    for (const item of items) el.appendChild(_buildRow(item, el, isSub));
    return el;
}

function _buildRow(item, menuEl, isSub) {
    if (item.separator) return _plainDiv('se-mg-menu-sep');
    if (item.heading) {
        const head = _plainDiv('se-mg-menu-head');
        head.textContent = item.heading;
        return head;
    }
    const row = htmlToElement(fillTemplate(tpl('MEMORY_GRAPH_MENU_ITEM'), {
        cls: _rowClasses(item),
        color: escAttr(item.color || 'transparent'),
        label: escHtml(item.label),
        hint: escHtml(item.hint ?? (item.submenu ? '▸' : '')),
        title: escAttr(item.title ?? ''),
    }));
    row.addEventListener('pointerenter', () => _onRowHover(item, row, menuEl, isSub));
    row.addEventListener('click', e => { e.stopPropagation(); _onRowClick(item, row, menuEl); });
    return row;
}

function _rowClasses(item) {
    return [
        item.color ? 'se-mg-has-swatch' : '',
        item.danger ? 'se-mg-danger' : '',
        item.disabled ? 'se-mg-disabled' : '',
        item.checked ? 'se-mg-checked' : '',
        item.submenu ? 'se-mg-has-sub' : '',
    ].filter(Boolean).join(' ');
}

function _plainDiv(cls) {
    const d = document.createElement('div');
    d.className = cls;
    return d;
}

function _onRowHover(item, row, menuEl, isSub) {
    if (isSub || !_menu) return;
    if (item.submenu && !item.disabled) _openSub(item, row, menuEl);
    else if (_menu.sub) { _menu.sub.remove(); _menu.sub = null; }
}

function _onRowClick(item, row, menuEl) {
    if (item.disabled) return;
    if (item.submenu) { _openSub(item, row, menuEl); return; }
    if (item.confirm && !row.classList.contains('se-mg-confirming')) {
        row.classList.add('se-mg-confirming');
        row.querySelector('.se-mg-menu-label').textContent = item.confirm;
        return;
    }
    closeMenu();
    item.run?.();
}

function _openSub(item, row, menuEl) {
    const s = getSession();
    if (!_menu || !s) return;
    if (_menu.sub?.dataset.owner === item.label) return;
    _menu.sub?.remove();
    const sub = _buildMenu(item.submenu(), true);
    sub.dataset.owner = item.label;
    s.stage.appendChild(sub);
    _menu.sub = sub;
    const stageRect = s.stage.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    let left = r.right - stageRect.left + 2;
    if (left + sub.offsetWidth > s.stage.clientWidth - 4) left = menuEl.offsetLeft - sub.offsetWidth - 2;
    placeInStage(sub, left, r.top - stageRect.top - 4);
}
