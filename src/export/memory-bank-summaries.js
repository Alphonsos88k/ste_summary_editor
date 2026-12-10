/**
 * @module memory-bank-summaries
 * @description The optional "From summaries" part of a Memory Bank: files under
 * `summaries/` compiled from entries, acts, causal links and supplementary files.
 * The Memory Graph is the primary source; these are extras (unticked by default).
 *
 * Pure — no jQuery, DOM or SillyTavern access. Callers pass plain data in.
 *
 * ## Rules
 * - The entry `notes` field is NEVER read: entries are copied into a fresh shape
 *   that has no notes property, so notes cannot leak into any file.
 * - Act notes / colours / ids are never written; only act names appear.
 * - Supplementary files contribute name, category, date/time/location and text only.
 */

import { sanitizeName, makeUniqueNamer, oneLine } from './memory-bank-utils.js';
import { sortChronologically, parseDateKey } from './memory-bank-dates.js';
import { buildLocationsFile, buildRelationshipsFile } from './memory-bank-places.js';

/**
 * @typedef {object} SummaryInput
 * @property {string} [characterName]
 * @property {Array<{num: number, content: string, date?: string, time?: string, location?: string, actId?: number|null}>} [entries]
 * @property {Array<{id: number, name: string, entryNums?: Iterable<number>}>} [acts]
 * @property {Record<number, number[]>} [causality] - effect → [causes].
 * @property {Array<{name: string, category: string, content?: string, editedContent?: string, date?: string, time?: string, location?: string}>} [supplementaryFiles]
 * @property {Object<string, string>} [categoryLabels] - category value → display label.
 */

/** @typedef {{path: string, content: string}} BankFile */
/** @typedef {import('./memory-bank-places.js').BankEntry} BankEntry */

/** Summary keys in bank order (each is a checkbox in the panel). */
export const SUMMARY_KEYS = Object.freeze([
    'summaries/timeline', 'summaries/clusters', 'summaries/locations',
    'summaries/relationships', 'summaries/character', 'summaries/misc',
]);

/** Supplementary-file categories that go into `summaries/character.txt`. Everything else → `summaries/misc/`. */
export const CHARACTER_CATEGORIES = Object.freeze(['character-notes', 'personalities']);

/** Human description of each summary key (README + panel). */
export const SUMMARY_INFO = Object.freeze({
    'summaries/timeline':      'Every entry in chronological order, one line each',
    'summaries/clusters':      'One file per act, plus unassigned entries',
    'summaries/locations':     'Current status per place (newest entry wins)',
    'summaries/relationships': 'Cause → effect chains between entries',
    'summaries/character':     'Character notes and personality files',
    'summaries/misc':          'Other supplementary files (world, timeline notes, …)',
});

/**
 * Copy entries into the bank's own shape (no notes) and attach act names.
 * @param {SummaryInput} input
 * @returns {BankEntry[]} Entries in chronological order.
 */
export function normalizeEntries(input) {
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
export function rangeOf(entries) {
    const nums = entries.map(e => e.num);
    return `#${Math.min(...nums)}–#${Math.max(...nums)}`;
}

/** Earliest → latest real dates among entries, e.g. ` · story dates 03/01/24 → 05/02/24`, or ''. */
export function dateSpan(ordered) {
    const dated = ordered.filter(e => parseDateKey(e.date) !== null)
        .sort((a, b) => parseDateKey(a.date) - parseDateKey(b.date));
    if (dated.length === 0) return '';
    return ` · story dates ${dated[0].date} → ${dated.at(-1).date}`;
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

// ─── Builders (one per summary key) ───────────────────────────────────────

function buildCharacter({ supp, labels, characterName }) {
    const files = supp.filter(f => CHARACTER_CATEGORIES.includes(f.category) && suppText(f));
    if (files.length === 0) return [];
    const blocks = files.map(f => `=== ${suppHeader(f, labels)} ===\n${suppText(f)}`);
    const head = `CHARACTER — ${characterName}\nCompiled from ${files.length} character file(s).`;
    return [{ path: 'summaries/character.txt', content: `${head}\n\n${blocks.join('\n\n')}\n` }];
}

function buildTimeline({ ordered, characterName }) {
    if (ordered.length === 0) return [];
    const head = [
        `TIMELINE — ${characterName}`,
        `All ${ordered.length} story entries in chronological order (date/time when known, otherwise entry number).`,
        'Format: #entry [act] date time @location — what happened',
    ].join('\n');
    const body = ordered.map(e => formatEntryLine(e, true)).join('\n');
    return [{ path: 'summaries/timeline.txt', content: `${head}\n\n${body}\n` }];
}

function buildClusters({ ordered }) {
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
        files.push({ path: `summaries/clusters/${fileName}.txt`, content: `${head}\n\n${body}\n` });
    }
    const unassigned = files.findIndex(f => f.path === 'summaries/clusters/unassigned.txt');
    if (unassigned !== -1) files.push(...files.splice(unassigned, 1)); // unassigned last
    return files;
}

function buildLocations({ ordered }) {
    const content = buildLocationsFile(ordered);
    return content ? [{ path: 'summaries/locations.txt', content }] : [];
}

function buildRelationships({ ordered, causality }) {
    const content = buildRelationshipsFile(causality, new Map(ordered.map(e => [e.num, e])));
    return content ? [{ path: 'summaries/relationships.txt', content }] : [];
}

function buildMisc({ supp, labels }) {
    const unique = makeUniqueNamer();
    return supp
        .filter(f => !CHARACTER_CATEGORIES.includes(f.category) && suppText(f))
        .map(f => {
            const base = sanitizeName(String(f.name).replace(/\.[^.]+$/, ''), 'file');
            return { path: `summaries/misc/${unique(base)}.txt`, content: `SOURCE: ${suppHeader(f, labels)}\n\n${suppText(f)}\n` };
        });
}

const BUILDERS = Object.freeze({
    'summaries/timeline':      buildTimeline,
    'summaries/clusters':      buildClusters,
    'summaries/locations':     buildLocations,
    'summaries/relationships': buildRelationships,
    'summaries/character':     buildCharacter,
    'summaries/misc':          buildMisc,
});

// ─── Public API ───────────────────────────────────────────────────────────

/**
 * Compile the summary-derived files, grouped by summary key.
 * @param {SummaryInput} input
 * @param {Iterable<string>} [keys] - Summary keys to build (default: all).
 * @returns {Map<string, BankFile[]>} key → files (keys with no files are omitted).
 */
export function buildSummaryFiles(input, keys = SUMMARY_KEYS) {
    const ctx = {
        ordered:       normalizeEntries(input),
        supp:          (input.supplementaryFiles ?? []).filter(f => f?.category && f.category !== 'none'),
        labels:        input.categoryLabels ?? {},
        causality:     input.causality ?? {},
        characterName: input.characterName || 'story',
    };
    const wanted = new Set(keys);
    const out = new Map();
    for (const key of SUMMARY_KEYS) {
        if (!wanted.has(key)) continue;
        const files = BUILDERS[key](ctx);
        if (files.length) out.set(key, files);
    }
    return out;
}
