/**
 * @module memory-bank-dates
 * @description Date helpers for the Memory Bank export: parse entry dates/times,
 * sort entries chronologically, and find a story date inside free text (used to
 * order Memory Graph event nodes).
 *
 * Pure — no jQuery, DOM or SillyTavern access.
 */

const MONTH = String.raw`(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?`;
const MONTH_WORD = new RegExp(String.raw`\b${MONTH}`, 'i');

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

/** Date shapes searched for inside free text, most specific first. */
const DATE_IN_TEXT = [
    /\b\d{4}-\d{2}-\d{2}\b/,
    /\b\d{1,2}\/\d{1,2}\/(?:\d{4}|\d{2})\b/,
    new RegExp(String.raw`\b${MONTH}\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}\b`, 'i'),
    new RegExp(String.raw`\b\d{1,2}(?:st|nd|rd|th)?\s+${MONTH},?\s+\d{4}\b`, 'i'),
];

/**
 * Find the first real date mentioned in free text.
 * @param {string} text
 * @returns {{key: number, raw: string}|null} Sortable key + the text as written.
 */
export function findDateInText(text) {
    const s = String(text ?? '');
    for (const re of DATE_IN_TEXT) {
        const m = re.exec(s);
        if (!m) continue;
        const key = parseDateKey(m[0].replace(/(\d)(st|nd|rd|th)\b/i, '$1'));
        if (key !== null) return { key, raw: m[0] };
    }
    return null;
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
export function compareKeys(a, b) {
    if (a === b) return 0;
    return a < b ? -1 : 1;
}
