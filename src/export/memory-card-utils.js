/**
 * @module memory-card-utils
 * @description Pure helpers for the Memory Card export: name sanitising, text
 * snippets, size/token estimates, chronological sorting and Databank naming.
 *
 * No jQuery, DOM or SillyTavern access — safe to import in node for testing.
 */

/** Folder keys in the order they appear in the card. */
export const CARD_FOLDERS = Object.freeze(['character', 'timeline', 'clusters', 'locations', 'misc']);

/** Supplementary-file categories that belong in `character/`. Everything else goes to `misc/`. */
export const CHARACTER_CATEGORIES = Object.freeze(['character-notes', 'personalities']);

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/;

/**
 * Turn any label into a safe, lowercase file/folder name: `a-z 0-9 _ -` only.
 * Never contains `__` (reserved as the Databank name separator).
 * @param {string} raw
 * @param {string} [fallback='file'] - Used when nothing safe is left.
 * @returns {string}
 */
export function sanitizeName(raw, fallback = 'file') {
    const safe = String(raw ?? '')
        .normalize('NFKD').replaceAll(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replaceAll(/[^a-z0-9_-]+/g, '-')
        .replaceAll(/_{2,}/g, '_')
        .replaceAll(/-{2,}/g, '-')
        .replaceAll(/^[-_]+|[-_]+$/g, '')
        .slice(0, 60)
        .replace(/[-_]+$/, '');
    if (!safe) return fallback;
    return WINDOWS_RESERVED.test(safe) ? `${safe}-file` : safe;
}

/**
 * Create a namer that hands out unique names, adding `-2`, `-3`… on collision.
 * @param {string[]} [reserved] - Names that are already taken.
 * @returns {(base: string) => string}
 */
export function makeUniqueNamer(reserved = []) {
    const used = new Set(reserved);
    return (base) => {
        let name = base;
        let suffix = 2;
        while (used.has(name)) name = `${base}-${suffix++}`;
        used.add(name);
        return name;
    };
}

/** Collapse all whitespace (including newlines) to single spaces. */
export function oneLine(text) {
    return String(text ?? '').replaceAll(/\s+/g, ' ').trim();
}

/**
 * Shorten text to at most `max` characters, cutting at a word boundary.
 * @param {string} text
 * @param {number} [max=160]
 * @returns {string}
 */
export function snippet(text, max = 160) {
    const flat = oneLine(text);
    if (flat.length <= max) return flat;
    const cut = flat.slice(0, max);
    const lastSpace = cut.lastIndexOf(' ');
    return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** Rough token estimate — same chars/4 rule the Export tab uses. */
export function estimateTokens(text) {
    return Math.ceil(String(text ?? '').length / 4);
}

/** UTF-8 byte length of a string. */
export function byteLength(text) {
    return new TextEncoder().encode(String(text ?? '')).length;
}

// ─── Chronological sorting ────────────────────────────────────────────────

const MONTH_WORD = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?/i;

/**
 * Parse an entry date into a sortable number, or null if it isn't a real date.
 * Handles the date picker's `MM/DD/YY`, `MM/DD/YYYY`, ISO `YYYY-MM-DD`, and
 * "March 3, 2024"-style dates with a 4-digit year. Free text ("Day 3") → null.
 * @param {string} str
 * @returns {number|null}
 */
export function parseDateKey(str) {
    const s = String(str ?? '').trim();
    if (!s) return null;
    const mdy = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s);
    if (mdy) {
        const year = mdy[3].length === 2 ? 2000 + Number(mdy[3]) : Number(mdy[3]);
        return Date.UTC(year, Number(mdy[1]) - 1, Number(mdy[2]));
    }
    const looksParseable = /^\d{4}-\d{2}-\d{2}/.test(s) || (MONTH_WORD.test(s) && /\b\d{4}\b/.test(s));
    if (!looksParseable) return null;
    const ms = Date.parse(s);
    return Number.isNaN(ms) ? null : ms;
}

/**
 * Parse an entry time (`09:30 PM`, `21:30`, `9pm`) into minutes after midnight.
 * @param {string} str
 * @returns {number|null}
 */
export function parseTimeKey(str) {
    const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(String(str ?? '').trim());
    if (!m || (!m[2] && !m[3])) return null;
    let hour = Number(m[1]);
    const ampm = m[3]?.toLowerCase();
    if (ampm === 'pm' && hour < 12) hour += 12;
    if (ampm === 'am' && hour === 12) hour = 0;
    return hour * 60 + Number(m[2] ?? 0);
}

/**
 * Sort entries chronologically. Entries with a real date/time sort by it. An
 * entry without a date inherits the LATEST date/time seen so far (by number),
 * so undated present-day scenes after a dated flashback stay in the present
 * instead of being filed under the flashback's date. Ties → entry number.
 * @template {{num: number, date?: string, time?: string}} T
 * @param {T[]} entries
 * @returns {T[]}
 */
export function sortChronologically(entries) {
    const latest = { d: -Infinity, t: -1 };
    const keyed = [...entries].sort((a, b) => a.num - b.num).map(entry => {
        const d = parseDateKey(entry.date);
        const t = parseTimeKey(entry.time);
        if (d === null) return { entry, d: latest.d, t: t ?? latest.t };
        const key = { entry, d, t: t ?? -1 };
        if (d > latest.d || (d === latest.d && key.t > latest.t)) {
            latest.d = d;
            latest.t = key.t;
        }
        return key;
    });
    keyed.sort((a, b) => compareKeys(a.d, b.d) || a.t - b.t || a.entry.num - b.entry.num);
    return keyed.map(k => k.entry);
}

/** Compare two numbers that may both be -Infinity (avoids NaN from -Inf - -Inf). */
function compareKeys(a, b) {
    if (a === b) return 0;
    return a < b ? -1 : 1;
}

// ─── Databank naming ──────────────────────────────────────────────────────

/**
 * Databank display name for a card file: `<card>__<folder>__<file>.txt`,
 * or `<card>__README.txt` for the root readme.
 * @param {string} cardName - Already sanitised card name.
 * @param {string} path - Card-relative path, e.g. `timeline/timeline.txt`.
 * @returns {string}
 */
export function databankNameFor(cardName, path) {
    return `${cardName}__${path.split('/').join('__')}`;
}

/**
 * True only for attachment names this exact card produced — the strict pattern
 * means hand-made attachments are never matched, even with a similar prefix.
 * @param {string} name - Attachment display name.
 * @param {string} cardName - Already sanitised card name.
 * @returns {boolean}
 */
export function isCardAttachmentName(name, cardName) {
    if (typeof name !== 'string' || !cardName) return false;
    const esc = cardName.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
    const folders = CARD_FOLDERS.join('|');
    return new RegExp(String.raw`^${esc}__(?:README\.txt|(?:${folders})__[a-z0-9_-]+\.txt)$`).test(name);
}
