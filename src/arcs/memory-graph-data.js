/**
 * @module memory-graph-data
 * @description Pure helper that lists the story's items (entries, unique locations, acts)
 * in the shape `syncStoryNodes()` (memory-graph-model.js) expects.
 *
 * No jQuery, no DOM, no imports — testable with plain Node.
 * Keys are the `ref.key` values of story nodes:
 * - entry    → String(entry.num)
 * - location → normalised location (trimmed, inner whitespace collapsed, lowercase)
 * - act      → String(act.id)
 */

/**
 * Display form of a location: trimmed with inner whitespace collapsed (case kept).
 * @param {string} raw
 * @returns {string}
 */
export function cleanLocationText(raw) {
    return String(raw ?? '').trim().replaceAll(/\s+/g, ' ');
}

/**
 * Normalise a location for grouping: trim, collapse inner whitespace, lowercase.
 * @param {string} raw
 * @returns {string} Empty string when there is no usable location.
 */
export function normalizeLocationKey(raw) {
    return cleanLocationText(raw).toLowerCase();
}

/** An entry node shows only its number ("#12"); the entry text is the node body. */
const entryLabel = e => `#${e.num}`;

/**
 * @typedef {{ key: string, label: string, text: string, color?: string }} StoryItem
 */

/**
 * List the story's items for the Memory Graph story sync.
 * @param {{ entries: Iterable<any>, acts: Iterable<any> }} data
 * @returns {{ entry: StoryItem[], location: StoryItem[], act: StoryItem[] }}
 */
export function listStoryItems({ entries, acts }) {
    const sorted = [...entries].filter(e => e && Number.isFinite(e.num)).sort((a, b) => a.num - b.num);
    const entry = sorted.map(e => ({ key: String(e.num), label: entryLabel(e), text: String(e.content ?? '').trim() }));

    const places = new Map();
    for (const e of sorted) {
        const key = normalizeLocationKey(e.location);
        if (key && !places.has(key)) {
            const name = cleanLocationText(e.location);
            places.set(key, { key, label: name, text: name });
        }
    }

    const act = [...acts].filter(a => a && a.id != null).map(a => {
        const name = String(a.name || `Act ${a.id}`).trim();
        return { key: String(a.id), label: name, text: name, color: a.color?.bg || '' };
    });
    return { entry, location: [...places.values()], act };
}
