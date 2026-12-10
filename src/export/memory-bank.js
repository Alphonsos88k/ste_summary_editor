/**
 * @module memory-bank
 * @description Memory Bank panel (Export tab → 🧠 Memory Bank). A draggable,
 * non-modal panel with a bank name, a folder checklist built from what exists
 * (Memory Graph folders with node counts, plus optional summary-derived files),
 * a live preview tree (file sizes + token estimates), "Download .zip" and
 * "Replace in Databank".
 *
 * Compilation lives in memory-bank-data.js (pure); Databank replace in
 * memory-bank-databank.js. Every action reads LIVE state. Panel state (ticks)
 * is ephemeral — reset on close, never persisted.
 */

import { state } from '../core/state.js';
import { escHtml, escAttr, spawnPanel, debounce } from '../core/utils.js';
import { loadTemplate, fillTemplate } from '../core/template-loader.js';
import { TEMPLATES, FILE_SIZE_LIMIT_KB } from '../core/constants.js';
import { seAlert } from '../core/dialogs.js';
import { SUPP_CATEGORIES } from '../ingest/files-panel.js';
import { buildZipBlob, downloadFile } from './export.js';
import { buildMemoryBank, listBankFolders, FOLDER_INFO } from './memory-bank-data.js';
import { sanitizeName, byteLength, estimateTokens, buildPreviewRows } from './memory-bank-utils.js';
import { replaceBankInDatabank } from './memory-bank-databank.js';

/** @type {HTMLElement|null} */
let _panel = null;
let _rowTmpl = '';
let _optTmpl = '';
/** Folder key → ticked? (only keys the user changed; defaults: graph on, summaries off). */
let _choices = new Map();
/** Signature of the last rendered checklist, so it is only rebuilt when folders change. */
let _folderSig = '';

// ─── Data ─────────────────────────────────────────────────────────────────

/** Name of the character currently open in SillyTavern, or '' if none. */
function currentCharacterName() {
    try {
        const ctx = SillyTavern.getContext();
        const id = ctx.characterId;
        return (id === undefined || id === null) ? '' : (ctx.characters?.[id]?.name ?? '');
    } catch {
        return '';
    }
}

function defaultBankName() {
    return sanitizeName(`memory-bank-${currentCharacterName() || 'story'}`, 'memory-bank-story');
}

/** Sanitised bank name from the input (falls back to the default). */
function readBankName() {
    const raw = /** @type {HTMLInputElement|null} */ (_panel?.querySelector('#se-mb-name'))?.value ?? '';
    return sanitizeName(raw, defaultBankName());
}

/** Plain copies of live state (notes are dropped inside the pure builders). */
function liveInput() {
    return {
        characterName:      currentCharacterName() || 'story',
        graph:              /** @type {any} */ (state).memoryGraph,
        entries:            [...state.entries.values()],
        acts:               [...state.acts.values()].map(a => ({ id: a.id, name: a.name, entryNums: [...a.entryNums] })),
        causality:          state.causality,
        supplementaryFiles: [...state.supplementaryFiles.values()],
        categoryLabels:     Object.fromEntries(SUPP_CATEGORIES.map(c => [c.value, c.label])),
    };
}

const isTicked = (key, isGraph) => _choices.get(key) ?? isGraph;

/** Compile the bank from live state with the current ticks. */
function compileBank() {
    const input = liveInput();
    const listing = listBankFolders(input);
    const include = [
        ...listing.graph.filter(o => isTicked(o.key, true)),
        ...listing.summaries.filter(o => isTicked(o.key, false)),
    ].map(o => o.key);
    const bankName = readBankName();
    return { bankName, listing, files: buildMemoryBank({ ...input, bankName, include }) };
}

// ─── Checklist ────────────────────────────────────────────────────────────

/** `character/`, `summaries/clusters/`, `summaries/timeline.txt`. */
function optionName(key) {
    const isFolder = !key.startsWith('summaries/') || /\/(clusters|misc)$/.test(key);
    return isFolder ? `${key}/` : `${key}.txt`;
}

function optionsHtml(options, isGraph) {
    return options.map(o => fillTemplate(_optTmpl, {
        key:     escAttr(o.key),
        checked: isTicked(o.key, isGraph) ? 'checked' : '',
        name:    escHtml(optionName(o.key)),
        count:   escHtml(o.unit),
        hint:    escAttr(o.hint),
    })).join('');
}

/** Rebuild both checklists when the set of available folders (or counts) changed. */
function renderFolderOptions(listing) {
    const sig = JSON.stringify([listing.graph, listing.summaries].map(list => list.map(o => `${o.key}:${o.unit}`)));
    const { stats } = listing;
    _panel.querySelector('#se-mb-graph-stats').textContent =
        `${stats.linked} linked node${stats.linked === 1 ? '' : 's'} exported · ${stats.skipped} unlinked skipped`;
    if (sig === _folderSig) return;
    _folderSig = sig;
    _panel.querySelector('#se-mb-graph-folders').innerHTML = optionsHtml(listing.graph, true);
    _panel.querySelector('#se-mb-summary-folders').innerHTML = optionsHtml(listing.summaries, false);
    /** @type {HTMLElement} */ (_panel.querySelector('#se-mb-empty-graph')).hidden = stats.nodes > 0;
    /** @type {HTMLElement} */ (_panel.querySelector('#se-mb-no-summaries')).hidden = listing.summaries.length > 0;
}

// ─── Preview ──────────────────────────────────────────────────────────────

function formatSize(bytes) {
    return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

function treeRow(icon, name, text, { depth = 0, folder = false, title = '' } = {}) {
    const bytes = byteLength(text);
    const over = !folder && bytes > FILE_SIZE_LIMIT_KB * 1024;
    const cls = [`se-mb-depth-${Math.min(depth, 4)}`, folder ? 'se-mb-row-folder' : '', over ? 'se-mb-row-over' : ''].join(' ');
    return fillTemplate(_rowTmpl, {
        rowCls: cls,
        title:  escAttr(over ? `Over the ${FILE_SIZE_LIMIT_KB} KB RAG size guideline` : title),
        icon,
        name:   escHtml(name),
        size:   formatSize(bytes),
        tokens: `~${estimateTokens(text).toLocaleString()} tok`,
    });
}

function renderPreview() {
    if (!_panel) return;
    const { bankName, listing, files } = compileBank();
    renderFolderOptions(listing);
    const all = files.map(f => f.content).join('');
    const rows = [treeRow('&#x1F4C1;', `${bankName}/`, all, { folder: true })];
    for (const row of buildPreviewRows(files)) {
        const title = FOLDER_INFO[row.path.replace(/(\/|\.txt)$/, '')] ?? '';
        rows.push(treeRow(row.folder ? '&#x1F4C1;' : '&#x1F4C4;', row.name, row.content, { depth: row.depth, folder: row.folder, title }));
    }
    _panel.querySelector('#se-mb-tree').innerHTML = rows.join('');
    _panel.querySelector('#se-mb-total').textContent =
        `${files.length} files · ${formatSize(byteLength(all))} · ~${estimateTokens(all).toLocaleString()} tok`;
    _panel.querySelector('#se-mb-name-hint').textContent = `Zip folder: ${bankName}/ · Databank names: ${bankName}__<folder>__<file>.txt`;
    const empty = files.length <= 1;
    _panel.querySelectorAll('.se-mb-action').forEach(b => { /** @type {HTMLButtonElement} */ (b).disabled = empty; });
    setStatus(empty ? 'Nothing to export yet — link some nodes in your Memory Graph, or tick summary-derived files.' : '');
}

function setStatus(text) {
    const el = _panel?.querySelector('#se-mb-status');
    if (el) el.textContent = text;
}

// ─── Actions ──────────────────────────────────────────────────────────────

function onDownload() {
    const { bankName, files } = compileBank();
    const zip = buildZipBlob(files.map(f => ({ name: `${bankName}/${f.path}`, content: f.content })));
    downloadFile(`${bankName}.zip`, zip, 'application/zip');
}

async function onReplace() {
    const { bankName, files } = compileBank();
    const buttons = [..._panel.querySelectorAll('.se-mb-action')].map(b => /** @type {HTMLButtonElement} */ (b));
    buttons.forEach(b => { b.disabled = true; });
    try {
        await replaceBankInDatabank(bankName, files, (done, total) => setStatus(`Uploading ${done} / ${total}…`));
    } catch (err) {
        console.error('[Summary Editor] Memory Bank replace failed:', err);
        await seAlert(`Replace in Databank failed: ${err.message}`, 'Memory Bank');
    } finally {
        if (_panel) renderPreview();
    }
}

function onFolderToggle(e) {
    const chk = /** @type {HTMLInputElement} */ (e.target);
    if (!chk.matches?.('.se-mb-folder-chk')) return;
    _choices.set(chk.dataset.folder, chk.checked);
    renderPreview();
}

// ─── Panel lifecycle ──────────────────────────────────────────────────────

/** Open the Memory Bank panel (or refresh it if already open). */
export async function openMemoryBank() {
    if (_panel) { renderPreview(); return; }
    const overlay = document.getElementById('se-modal-overlay');
    if (!overlay) return;

    const [panelTmpl, optTmpl, rowTmpl] = await Promise.all([
        loadTemplate(TEMPLATES.MEMORY_BANK_PANEL),
        loadTemplate(TEMPLATES.MEMORY_BANK_FOLDER_OPTION),
        loadTemplate(TEMPLATES.MEMORY_BANK_TREE_ROW),
    ]);
    if (_panel) return; // opened twice while templates were loading
    _rowTmpl = rowTmpl;
    _optTmpl = optTmpl;

    const wrap = document.createElement('div');
    wrap.innerHTML = fillTemplate(panelTmpl, { bankName: escAttr(defaultBankName()) });
    _panel = /** @type {HTMLElement} */ (wrap.firstElementChild);
    overlay.appendChild(_panel);
    spawnPanel(_panel, overlay, '.se-float-panel-header');

    _panel.querySelectorAll('.se-mb-close').forEach(b => b.addEventListener('click', closeMemoryBank));
    const onNameInput = debounce(renderPreview, 200);
    _panel.querySelector('#se-mb-name').addEventListener('input', () => onNameInput());
    _panel.addEventListener('change', onFolderToggle);
    _panel.addEventListener('pointerenter', renderPreview); // graph may have changed while away
    _panel.querySelector('#se-mb-download').addEventListener('click', onDownload);
    _panel.querySelector('#se-mb-replace').addEventListener('click', onReplace);
    renderPreview();
}

/** Close the panel. Safe to call when it isn't open (used by Clear All paths). */
export function closeMemoryBank() {
    _panel?.remove();
    _panel = null;
    _choices = new Map();
    _folderSig = '';
}
