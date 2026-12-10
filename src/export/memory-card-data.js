/**
 * @module memory-card-data
 * @description Compiles curated Summary Editor data into a Memory Card — a set of
 * folder-structured text files meant to replace a pile of old summaries in the
 * SillyTavern Databank (one current answer per topic → cleaner RAG hits).
 *
 * Pure — no jQuery, DOM or SillyTavern access. Callers pass plain data in.
 *
 * ## Rules
 * - The entry `notes` field is NEVER read: entries are copied into a fresh shape
 *   that has no notes property, so notes cannot leak into any file.
 * - Act notes / colours / ids are never written; only act names appear.
 * - Folders with nothing to say are left out (README lists what is present).
 */

import {
    CARD_FOLDERS, CHARACTER_CATEGORIES, sanitizeName, makeUniqueNamer,
    oneLine, sortChronologically, parseDateKey,
} from './memory-card-utils.js';
import { buildLocationsFile, buildRelationshipsFile } from './memory-card-places.js';

/**
 * @typedef {object} MemoryCardInput
 * @property {string} cardName - Sanitised card name (root folder / Databank prefix).
 * @property {string} [characterName]
 * @property {Array<{num: number, content: string, date?: string, time?: string, location?: string, actId?: number|null}>} entries
 * @property {Array<{id: number, name: string, entryNums?: Iterable<number>}>} [acts]
 * @property {Record<number, number[]>} [causality] - effect → [causes].
 * @property {Array<{name: string, category: string, content?: string, editedContent?: string, date?: string, time?: string, location?: string}>} [supplementaryFiles]
 * @property {Object<string, string>} [categoryLabels] - category value → display label.
 * @property {Iterable<string>} [include] - Folder keys to include (default: all).
 * @property {string} [generatedAt] - ISO timestamp (default: now).
 */

/** @typedef {{path: string, content: string}} CardFile */
/** @typedef {import('./memory-card-places.js').CardEntry} CardEntry */

/** Human description of each folder (shown in the README and the panel). */
export const FOLDER_INFO = Object.freeze({
    character: 'Character notes and personality files',
    timeline:  'Every entry in chronological order, one line each',
    clusters:  'One file per act, plus unassigned entries',
    locations: 'Current status per place + cause → effect chains',
    misc:      'Other supplementary files (world, timeline notes, …)',
});

/**
 * Copy entries into the card's own shape (no notes) and attach act names.
 * @param {MemoryCardInput} input
 * @returns {CardEntry[]} Entries in chronological order.
 */
function normalizeEntries(input) {
    const actNames = new Map();
    const actByNum = new Map();
    for (const act of input.acts ?? []) {
        actNames.set(act.id, oneLine(act.name) || `Act ${act.id}`);
        for (const num of act.entryNums ?? []) actByNum.set(Number(num), act.id);
    }
    const entries = (input.entries ?? []).map(e => {
        const actId = actNames.has(e.actId) ? e.actId : (actByNum.get(Number(e.num)) ?? null);
        return {
            num:      Number(e.num),
            content:  String(e.content ?? ''),
            date:     oneLine(e.date),
            time:     oneLine(e.time),
            location: oneLine(e.location),
            actId,
            act:      actNames.get(actId) ?? '',
        };
    });
    return sortChronologically(entries);
}

/** `#N [Act] date time @location — content` (empty parts omitted). */
function formatEntryLine(entry, withAct) {
    const parts = [`#${entry.num}`];
    if (withAct && entry.act) parts.push(`[${entry.act}]`);
    if (entry.date) parts.push(entry.date);
    if (entry.time) parts.push(entry.time);
    if (entry.location) parts.push(`@${entry.location}`);
    return `${parts.join(' ')} — ${oneLine(entry.content)}`;
}

/** `#min–#max` for a list of entries. */
function rangeOf(entries) {
    const nums = entries.map(e => e.num);
    return `#${Math.min(...nums)}–#${Math.max(...nums)}`;
}

/** Supplementary file text: edited version when present, else the original. */
function suppText(file) {
    const edited = String(file.editedContent ?? '');
    return (edited.trim() ? edited : String(file.content ?? '')).trim();
}

/** Header line for a supplementary file: name, category label and metadata (never notes). */
function suppHeader(file, labels) {
    const meta = [['date', file.date], ['time', file.time], ['location', file.location]]
        .filter(([, v]) => oneLine(v)).map(([k, v]) => `${k}: ${oneLine(v)}`);
    const label = labels[file.category] ?? file.category;
    const metaText = meta.length ? ' [' + meta.join(' | ') + ']' : '';
    return `${file.name} (${label})${metaText}`;
}

// ─── Folder builders ──────────────────────────────────────────────────────

function buildCharacterFolder(supp, labels, characterName) {
    const files = supp.filter(f => CHARACTER_CATEGORIES.includes(f.category) && suppText(f));
    if (files.length === 0) return [];
    const blocks = files.map(f => `=== ${suppHeader(f, labels)} ===\n${suppText(f)}`);
    const head = `CHARACTER — ${characterName}\nCompiled from ${files.length} character file(s).`;
    return [{ path: 'character/character.txt', content: `${head}\n\n${blocks.join('\n\n')}\n` }];
}

function buildTimelineFolder(ordered, characterName) {
    if (ordered.length === 0) return [];
    const head = [
        `TIMELINE — ${characterName}`,
        `All ${ordered.length} story entries in chronological order (date/time when known, otherwise entry number).`,
        'Format: #entry [act] date time @location — what happened',
    ].join('\n');
    const body = ordered.map(e => formatEntryLine(e, true)).join('\n');
    return [{ path: 'timeline/timeline.txt', content: `${head}\n\n${body}\n` }];
}

function buildClustersFolder(ordered) {
    if (!ordered.some(e => e.act)) return []; // no acts → would just duplicate the timeline
    const groups = new Map(); // act id (null = unassigned) → entries; ids keep same-named acts apart
    for (const e of ordered) {
        const key = e.act ? e.actId : null;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(e);
    }
    const unique = makeUniqueNamer(groups.has(null) ? ['unassigned'] : []);
    const files = [];
    for (const entries of groups.values()) {
        const act = entries[0].act;
        const fileName = act ? unique(sanitizeName(act, 'act')) : 'unassigned';
        const title = act || 'Unassigned entries (no act)';
        const head = `CLUSTER: ${title}\n${entries.length} entries (${rangeOf(entries)}), in chronological order.`;
        const body = entries.map(e => formatEntryLine(e, false)).join('\n');
        files.push({ path: `clusters/${fileName}.txt`, content: `${head}\n\n${body}\n` });
    }
    const unassigned = files.findIndex(f => f.path === 'clusters/unassigned.txt');
    if (unassigned !== -1) files.push(...files.splice(unassigned, 1)); // unassigned last
    return files;
}

function buildLocationsFolder(ordered, causality) {
    const byNum = new Map(ordered.map(e => [e.num, e]));
    const files = [];
    const locations = buildLocationsFile(ordered);
    if (locations) files.push({ path: 'locations/locations.txt', content: locations });
    const relationships = buildRelationshipsFile(causality, byNum);
    if (relationships) files.push({ path: 'locations/relationships.txt', content: relationships });
    return files;
}

function buildMiscFolder(supp, labels) {
    const unique = makeUniqueNamer();
    return supp
        .filter(f => !CHARACTER_CATEGORIES.includes(f.category) && suppText(f))
        .map(f => {
            const base = sanitizeName(String(f.name).replace(/\.[^.]+$/, ''), 'file');
            return { path: `misc/${unique(base)}.txt`, content: `SOURCE: ${suppHeader(f, labels)}\n\n${suppText(f)}\n` };
        });
}

// ─── README ───────────────────────────────────────────────────────────────

/** Earliest → latest real dates among entries, e.g. `03/01/24 → 05/02/24`, or ''. */
function dateSpan(ordered) {
    const dated = ordered.filter(e => parseDateKey(e.date) !== null)
        .sort((a, b) => parseDateKey(a.date) - parseDateKey(b.date));
    if (dated.length === 0) return '';
    return ` · story dates ${dated[0].date} → ${dated.at(-1).date}`;
}

function buildReadme(input, ordered, files) {
    const name = input.characterName || 'story';
    const range = ordered.length ? `${rangeOf(ordered)} (${ordered.length} entries)${dateSpan(ordered)}` : 'no entries';
    const folderLines = CARD_FOLDERS.flatMap(folder => {
        const inFolder = files.filter(f => f.path.startsWith(`${folder}/`));
        if (inFolder.length === 0) return [];
        return [`${folder}/ — ${FOLDER_INFO[folder]}`, ...inFolder.map(f => `    ${f.path.slice(folder.length + 1)}`)];
    });
    return [
        `MEMORY CARD: ${input.cardName}`,
        `Character: ${name}`,
        `Generated: ${input.generatedAt ?? new Date().toISOString()} by Summary Editor`,
        `Entries covered: ${range}`,
        '',
        'WHAT THIS IS',
        'A curated snapshot of the story so far, compiled from edited summaries. It replaces',
        'older summary files so retrieval finds one current answer per topic.',
        '',
        'CONTENTS',
        ...(folderLines.length ? folderLines : ['(only this README)']),
        '',
        'HOW TO USE',
        '- Keep these files in the character\'s Data Bank (Summary Editor → Export → Memory Card →',
        '  Replace in Databank swaps out the previous version of this card automatically).',
        '- When facts disagree, the newest entry wins: locations.txt shows each place\'s latest state.',
        '- Re-generate the card after editing summaries; do not hand-edit these files.',
        '',
    ].join('\n');
}

// ─── Public API ───────────────────────────────────────────────────────────

/**
 * Compile a Memory Card from plain data.
 * @param {MemoryCardInput} input
 * @returns {CardFile[]} Card-relative paths (README first), e.g. `timeline/timeline.txt`.
 */
export function buildMemoryCard(input) {
    const include = new Set(input.include ?? CARD_FOLDERS);
    const ordered = normalizeEntries(input);
    const supp = (input.supplementaryFiles ?? []).filter(f => f?.category && f.category !== 'none');
    const labels = input.categoryLabels ?? {};
    const characterName = input.characterName || 'story';

    const builders = {
        character: () => buildCharacterFolder(supp, labels, characterName),
        timeline:  () => buildTimelineFolder(ordered, characterName),
        clusters:  () => buildClustersFolder(ordered),
        locations: () => buildLocationsFolder(ordered, input.causality ?? {}),
        misc:      () => buildMiscFolder(supp, labels),
    };
    const files = CARD_FOLDERS.filter(f => include.has(f)).flatMap(f => builders[f]());
    return [{ path: 'README.txt', content: buildReadme(input, ordered, files) }, ...files];
}
