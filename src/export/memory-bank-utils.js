/**
 * @module memory-bank-utils
 * @description Pure helpers for the Memory Bank export: name sanitising, text
 * snippets, size/token estimates, Databank naming/matching and the preview tree.
 *
 * No jQuery, DOM or SillyTavern access — safe to import in node for testing.
 */

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/;

/**
 * Turn any label into a safe, lowercase file/folder name: `a-z 0-9 _ -` only.
 * Never contains `__` (reserved as the Databank path separator) and never
 * starts or ends with `-` / `_`.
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

// ─── Databank naming ──────────────────────────────────────────────────────

/**
 * Databank display name for a bank file: the bank-relative path with every `/`
 * replaced by `__`, e.g. `<bank>__misc__spells__fireball.txt`, `<bank>__README.txt`.
 * @param {string} bankName - Already sanitised bank name.
 * @param {string} path - Bank-relative path, e.g. `timeline/events.txt`.
 * @returns {string}
 */
export function databankNameFor(bankName, path) {
    return `${bankName}__${path.split('/').join('__')}`;
}

/** One sanitised path segment: single `_` allowed, never `__`, no leading/trailing `_`. */
const SEG = '[a-z0-9-]+(?:_[a-z0-9-]+)*';
/** Every file shape the bank can produce, after the `<bank>__` prefix. */
const BANK_FILE_SHAPES = [
    String.raw`README\.txt`,
    `(?:character|locations|timeline|acts|entries|items|factions|lore|clusters)__${SEG}\\.txt`,
    `misc__${SEG}__${SEG}\\.txt`,
    String.raw`summaries__(?:timeline|locations|relationships|character)\.txt`,
    `summaries__(?:clusters|misc)__${SEG}\\.txt`,
];

/**
 * True only for attachment names this exact bank produced — the strict pattern
 * means hand-made attachments and other banks' files are never matched.
 * @param {string} name - Attachment display name.
 * @param {string} bankName - Already sanitised bank name.
 * @returns {boolean}
 */
export function isBankAttachmentName(name, bankName) {
    if (typeof name !== 'string' || !bankName) return false;
    const esc = bankName.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
    return new RegExp(`^${esc}__(?:${BANK_FILE_SHAPES.join('|')})$`).test(name);
}

// ─── Preview tree ─────────────────────────────────────────────────────────

/**
 * @typedef {object} TreeRow
 * @property {number} depth - 1 = directly inside the bank folder.
 * @property {string} name - File or folder name (folders end with `/`).
 * @property {string} path - Bank-relative path (folders end with `/`).
 * @property {boolean} folder
 * @property {string} content - File text, or all file texts inside a folder.
 */

/**
 * Turn a flat file list into ordered rows for an indented preview tree.
 * Folders appear where their first file appears; a folder's content is the
 * concatenation of everything inside it (for size/token totals).
 * @param {Array<{path: string, content: string}>} files
 * @returns {TreeRow[]}
 */
export function buildPreviewRows(files) {
    const root = { children: new Map() };
    for (const file of files) {
        const parts = file.path.split('/');
        let node = root;
        parts.forEach((part, i) => {
            const isFile = i === parts.length - 1;
            const key = isFile ? part : `${part}/`;
            if (!node.children.has(key)) {
                const path = parts.slice(0, i + 1).join('/') + (isFile ? '' : '/');
                node.children.set(key, { name: key, path, folder: !isFile, content: '', children: new Map() });
            }
            node = node.children.get(key);
            node.content += file.content;
        });
    }
    const rows = [];
    const visit = (node, depth) => {
        for (const child of node.children.values()) {
            rows.push({ depth, name: child.name, path: child.path, folder: child.folder, content: child.content });
            visit(child, depth + 1);
        }
    };
    visit(root, 1);
    return rows;
}
