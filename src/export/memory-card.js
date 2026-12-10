/**
 * @module memory-card
 * @description Memory Card panel (Export tab → 🧠 Memory Card). A draggable,
 * non-modal panel with a card name, folder checklist, live preview tree
 * (file sizes + token estimates), "Download .zip" and "Replace in Databank".
 *
 * Compilation lives in memory-card-data.js (pure); Databank replace in
 * memory-card-databank.js. Panel state is ephemeral — nothing is persisted.
 */

import { state } from '../core/state.js';
import { escHtml, escAttr, spawnPanel, debounce } from '../core/utils.js';
import { loadTemplate, fillTemplate } from '../core/template-loader.js';
import { TEMPLATES, FILE_SIZE_LIMIT_KB } from '../core/constants.js';
import { seAlert } from '../core/dialogs.js';
import { SUPP_CATEGORIES } from '../ingest/files-panel.js';
import { buildZipBlob, downloadFile } from './export.js';
import { buildMemoryCard, FOLDER_INFO } from './memory-card-data.js';
import { CARD_FOLDERS, sanitizeName, byteLength, estimateTokens } from './memory-card-utils.js';
import { replaceCardInDatabank } from './memory-card-databank.js';

/** @type {HTMLElement|null} */
let _panel = null;
/** @type {string} */
let _rowTmpl = '';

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

/** Sanitised card name from the input (falls back to the default). */
function readCardName() {
    const raw = /** @type {HTMLInputElement|null} */ (_panel?.querySelector('#se-mc-name'))?.value ?? '';
    return sanitizeName(raw, defaultCardName());
}

function defaultCardName() {
    return sanitizeName(`memory-card-${currentCharacterName() || 'story'}`, 'memory-card-story');
}

/** Folder keys whose checkbox is ticked. */
function readIncludedFolders() {
    return [..._panel.querySelectorAll('.se-mc-folder-chk')]
        .filter(chk => /** @type {HTMLInputElement} */ (chk).checked)
        .map(chk => /** @type {HTMLElement} */ (chk).dataset.folder);
}

/** Compile the card from live state (plain copies — notes are dropped inside buildMemoryCard). */
function compileCard() {
    const cardName = readCardName();
    const files = buildMemoryCard({
        cardName,
        characterName:      currentCharacterName() || 'story',
        entries:            [...state.entries.values()],
        acts:               [...state.acts.values()].map(a => ({ id: a.id, name: a.name, entryNums: [...a.entryNums] })),
        causality:          state.causality,
        supplementaryFiles: [...state.supplementaryFiles.values()],
        categoryLabels:     Object.fromEntries(SUPP_CATEGORIES.map(c => [c.value, c.label])),
        include:            readIncludedFolders(),
    });
    return { cardName, files };
}

// ─── Preview ──────────────────────────────────────────────────────────────

function formatSize(bytes) {
    return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

function treeRow(icon, name, text, { depth = 0, folder = false, title = '' } = {}) {
    const bytes = byteLength(text);
    const over = !folder && bytes > FILE_SIZE_LIMIT_KB * 1024;
    const cls = [`se-mc-depth-${depth}`, folder ? 'se-mc-row-folder' : '', over ? 'se-mc-row-over' : ''].join(' ');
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
    const { cardName, files } = compileCard();
    const all = files.map(f => f.content).join('');
    const rows = [treeRow('&#x1F4C1;', `${cardName}/`, all, { folder: true })];
    rows.push(treeRow('&#x1F4C4;', 'README.txt', files[0].content, { depth: 1 }));
    for (const folder of CARD_FOLDERS) {
        const inFolder = files.filter(f => f.path.startsWith(`${folder}/`));
        if (inFolder.length === 0) continue;
        rows.push(treeRow('&#x1F4C1;', `${folder}/`, inFolder.map(f => f.content).join(''), { depth: 1, folder: true, title: FOLDER_INFO[folder] }));
        for (const f of inFolder) rows.push(treeRow('&#x1F4C4;', f.path.slice(folder.length + 1), f.content, { depth: 2 }));
    }
    _panel.querySelector('#se-mc-tree').innerHTML = rows.join('');
    _panel.querySelector('#se-mc-total').textContent =
        `${files.length} files · ${formatSize(byteLength(all))} · ~${estimateTokens(all).toLocaleString()} tok`;
    _panel.querySelector('#se-mc-name-hint').textContent = `Zip folder: ${cardName}/ · Databank names: ${cardName}__<folder>__<file>.txt`;
    const empty = files.length <= 1;
    _panel.querySelectorAll('.se-mc-action').forEach(b => { /** @type {HTMLButtonElement} */ (b).disabled = empty; });
    setStatus(empty ? 'Nothing to export yet — ingest entries or assign supplementary files first.' : '');
}

function setStatus(text) {
    const el = _panel?.querySelector('#se-mc-status');
    if (el) el.textContent = text;
}

// ─── Actions ──────────────────────────────────────────────────────────────

function onDownload() {
    const { cardName, files } = compileCard();
    const zip = buildZipBlob(files.map(f => ({ name: `${cardName}/${f.path}`, content: f.content })));
    downloadFile(`${cardName}.zip`, zip, 'application/zip');
}

async function onReplace() {
    const { cardName, files } = compileCard();
    const buttons = [..._panel.querySelectorAll('.se-mc-action')].map(b => /** @type {HTMLButtonElement} */ (b));
    buttons.forEach(b => { b.disabled = true; });
    try {
        await replaceCardInDatabank(cardName, files, (done, total) => setStatus(`Uploading ${done} / ${total}…`));
    } catch (err) {
        console.error('[Summary Editor] Memory Card replace failed:', err);
        await seAlert(`Replace in Databank failed: ${err.message}`, 'Memory Card');
    } finally {
        if (_panel) renderPreview();
    }
}

// ─── Panel lifecycle ──────────────────────────────────────────────────────

/** Open the Memory Card panel (or refresh it if already open). */
export async function openMemoryCard() {
    if (_panel) { renderPreview(); return; }
    const overlay = document.getElementById('se-modal-overlay');
    if (!overlay) return;

    const [panelTmpl, optTmpl, rowTmpl] = await Promise.all([
        loadTemplate(TEMPLATES.MEMORY_CARD_PANEL),
        loadTemplate(TEMPLATES.MEMORY_CARD_FOLDER_OPTION),
        loadTemplate(TEMPLATES.MEMORY_CARD_TREE_ROW),
    ]);
    if (_panel) return; // opened twice while templates were loading
    _rowTmpl = rowTmpl;
    const folderOptions = CARD_FOLDERS.map(key => fillTemplate(optTmpl, { key, hint: escAttr(FOLDER_INFO[key]) })).join('');

    const wrap = document.createElement('div');
    wrap.innerHTML = fillTemplate(panelTmpl, { cardName: escAttr(defaultCardName()), folderOptions });
    _panel = /** @type {HTMLElement} */ (wrap.firstElementChild);
    overlay.appendChild(_panel);
    spawnPanel(_panel, overlay, '.se-float-panel-header');

    _panel.querySelectorAll('.se-mc-close').forEach(b => b.addEventListener('click', closeMemoryCard));
    const onNameInput = debounce(renderPreview, 200);
    _panel.querySelector('#se-mc-name').addEventListener('input', () => onNameInput());
    _panel.querySelectorAll('.se-mc-folder-chk').forEach(c => c.addEventListener('change', renderPreview));
    _panel.querySelector('#se-mc-download').addEventListener('click', onDownload);
    _panel.querySelector('#se-mc-replace').addEventListener('click', onReplace);
    renderPreview();
}

/** Close the panel. Safe to call when it isn't open (used by Clear All paths). */
export function closeMemoryCard() {
    _panel?.remove();
    _panel = null;
}
