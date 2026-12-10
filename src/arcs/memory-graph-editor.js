/**
 * @module memory-graph-editor
 * @description Inline text editor that floats over a Memory Graph node on double-click.
 *
 * Markup comes from templates/partials/arcs/memory-graph-editor.html. The editor follows
 * its node while the graph moves (repositioned on every vis `afterDrawing`).
 * Enter or blur saves, Esc cancels. For entry content Shift+Enter inserts a newline.
 */

import { TEMPLATES } from '../core/constants.js';
import { loadTemplate, fillTemplate } from '../core/template-loader.js';
import { escHtml } from '../core/utils.js';

/** Per-kind captions and sizes. */
const KIND_CONFIG = {
    location: { caption: n => `Rename location · ${n.count} entr${n.count === 1 ? 'y' : 'ies'}`, rows: 1, spellcheck: false,
        hint: 'Enter saves · Esc cancels · an existing name merges' },
    act:      { caption: () => 'Rename act', rows: 1, spellcheck: false, hint: 'Enter saves · Esc cancels' },
    entry:    { caption: n => `Edit entry #${n.ref}`, rows: 7, spellcheck: true, hint: 'Enter saves · Shift+Enter new line · Esc cancels' },
};

/** @type {{ el: Element, net: any, host: Element, nodeId: string, finish: (save: boolean) => void } | null} */
let _ed = null;
/** Bumped per open so a slow template load can't attach a stale editor. */
let _openSeq = 0;

/**
 * Open the inline editor over a node. Any editor already open is closed without saving.
 * @param {{ net: any, host: Element, node: any, initialText: string, onSave: (text: string) => void }} opts
 */
export async function openNodeEditor({ net, host, node, initialText, onSave }) {
    closeNodeEditor();
    const seq = ++_openSeq;
    const cfg = KIND_CONFIG[node.kind];
    const tmpl = await loadTemplate(TEMPLATES.MEMORY_GRAPH_EDITOR);
    if (seq !== _openSeq || !host.isConnected) return;

    const shell = document.createElement('div');
    shell.innerHTML = fillTemplate(tmpl, {
        kind: node.kind, caption: escHtml(cfg.caption(node)), rows: cfg.rows,
        spellcheck: String(cfg.spellcheck), hint: escHtml(cfg.hint),
    }).trim();
    const el = shell.firstElementChild;
    host.parentElement.appendChild(el);
    const input = el.querySelector('.se-mg-editor-input');
    input.value = initialText;

    let done = false;
    const finish = (save) => {
        if (done) return;
        done = true;
        const text = input.value;
        el.remove();
        if (_ed?.el === el) _ed = null;
        if (save && text !== initialText) onSave(text);
    };
    _ed = { el, net, host, nodeId: node.id, finish };

    input.addEventListener('keydown', e => _onKey(e, node.kind, finish));
    input.addEventListener('blur', () => finish(true));
    el.addEventListener('pointerdown', e => e.stopPropagation()); // don't start a canvas drag

    repositionNodeEditor();
    input.focus();
    input.select();
}

/** Close the open editor (if any) without saving. */
export function closeNodeEditor() {
    _openSeq++;
    _ed?.finish(false);
    _ed = null;
}

/** Keep the editor centred on its node and inside the stage. */
export function repositionNodeEditor() {
    if (!_ed) return;
    const pos = _ed.net.getPositions([_ed.nodeId])[_ed.nodeId];
    if (!pos) { closeNodeEditor(); return; }
    const dom   = _ed.net.canvasToDOM(pos);
    const stage = _ed.host.parentElement;
    const { el } = _ed;
    const left = _clamp(dom.x - el.offsetWidth / 2, 4, stage.clientWidth - el.offsetWidth - 4);
    const top  = _clamp(dom.y - el.offsetHeight / 2, 4, stage.clientHeight - el.offsetHeight - 4);
    el.style.left = `${Math.round(left)}px`;
    el.style.top  = `${Math.round(top)}px`;
}

function _onKey(e, kind, finish) {
    if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation(); // the document-level Escape handler would close the whole editor modal
        finish(false);
        return;
    }
    if (e.key === 'Enter' && !(kind === 'entry' && e.shiftKey)) {
        e.preventDefault();
        finish(true);
    }
}

function _clamp(v, lo, hi) {
    return Math.max(lo, Math.min(v, Math.max(lo, hi)));
}
