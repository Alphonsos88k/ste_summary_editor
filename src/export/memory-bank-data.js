/**
 * @module memory-bank-data
 * @description Compiles a Memory Bank — folder-structured text files meant to
 * replace a pile of old summaries in the SillyTavern Databank (one current,
 * self-contained answer per topic → cleaner RAG hits).
 *
 * The hand-curated Memory Graph is the primary source (memory-bank-graph.js);
 * summary-derived files under `summaries/` are optional extras
 * (memory-bank-summaries.js). Pure — no jQuery, DOM or SillyTavern access.
 */

import { oneLine } from './memory-bank-utils.js';
import { buildGraphFiles, describeGraph, GRAPH_FOLDERS, GRAPH_FOLDER_INFO, MAX_NODE_FILES } from './memory-bank-graph.js';
import { buildSummaryFiles, normalizeEntries, rangeOf, dateSpan, SUMMARY_KEYS, SUMMARY_INFO } from './memory-bank-summaries.js';

/**
 * @typedef {import('./memory-bank-summaries.js').SummaryInput & {
 *   bankName: string,
 *   graph?: unknown,
 *   include?: Iterable<string>,
 *   generatedAt?: string,
 * }} MemoryBankInput
 * `include` holds graph folder keys (`character`, `misc`, …) and summary keys
 * (`summaries/timeline`, …). Default: every graph folder, no summaries.
 */

/** @typedef {{path: string, content: string}} BankFile */
/** @typedef {{key: string, count: number, unit: string, hint: string}} FolderOption */

/** Every folder description, keyed by graph folder or summary key. */
export const FOLDER_INFO = Object.freeze({ ...GRAPH_FOLDER_INFO, ...SUMMARY_INFO });

/** act id → act name, for `Source: act …` lines. */
function actNameMap(acts) {
    return Object.fromEntries((acts ?? []).map(a => [String(a.id), oneLine(a.name) || `Act ${a.id}`]));
}

/** `3 nodes`, `1 group`, … */
function plural(count, word) {
    return `${count} ${word}${count === 1 ? '' : 's'}`;
}

// ─── README ───────────────────────────────────────────────────────────────

/** Top-level folder → paths inside it (in file order). */
function groupByTopFolder(files) {
    const tops = new Map();
    for (const f of files) {
        const [top, ...rest] = f.path.split('/');
        if (!tops.has(top)) tops.set(top, []);
        tops.get(top).push(rest.join('/'));
    }
    return tops;
}

/** Indented lines for the subfolders/files directly inside misc/ or summaries/. */
function subfolderLines(innerPaths) {
    const subs = new Map();
    for (const p of innerPaths) {
        const sub = p.includes('/') ? `${p.split('/')[0]}/` : p;
        subs.set(sub, (subs.get(sub) ?? 0) + 1);
    }
    return [...subs].map(([sub, n]) => {
        const count = sub.endsWith('/') ? ` (${plural(n, 'file')})` : '';
        return `    ${sub}${count}`;
    });
}

/** Folder guide lines: one per top-level folder, with misc/ and summaries/ broken down. */
function folderGuide(files) {
    const lines = [];
    for (const [top, inner] of groupByTopFolder(files)) {
        const info = top === 'summaries' ? 'Optional extras compiled from the old summaries' : GRAPH_FOLDER_INFO[top];
        lines.push(`${top}/ — ${info} (${plural(inner.length, 'file')})`);
        if (top === 'misc' || top === 'summaries') lines.push(...subfolderLines(inner));
    }
    return lines;
}

function buildReadme(input, stats, files) {
    const hasSummaries = files.some(f => f.path.startsWith('summaries/'));
    const ordered = hasSummaries ? normalizeEntries(input) : [];
    const range = ordered.length ? `${rangeOf(ordered)} (${ordered.length} entries)${dateSpan(ordered)}` : 'none';
    const guide = folderGuide(files);
    return [
        `MEMORY BANK: ${input.bankName}`,
        `Character: ${input.characterName || 'story'}`,
        `Generated: ${input.generatedAt ?? new Date().toISOString()} by Summary Editor`,
        `Memory Graph: ${plural(stats.linked, 'linked node')} exported, ${plural(stats.links, 'relationship')}, ${plural(stats.clusters, 'cluster')}`,
        `Skipped: ${plural(stats.skipped, 'unlinked node')} (nodes with no relationship to another node are not exported)`,
        ...(hasSummaries ? [`Summary entries included: ${range}`] : []),
        '',
        'WHAT THIS IS',
        'A curated memory bank built from a hand-made Memory Graph. Every file is',
        'self-contained: it names its subject, category and source, and lists every',
        'relationship it has ("→ x Target" = this x Target, "← Source x" = Source x this),',
        'so retrieval finds one current answer per topic instead of contradictory old summaries.',
        '',
        'FOLDERS',
        ...(guide.length ? guide : ['(only this README)']),
        `Note: a category with more than ${MAX_NODE_FILES} nodes is written as a single all.txt in its folder.`,
        '',
        'HOW TO USE',
        '- Keep these files in the character\'s Data Bank (Summary Editor → Export → Memory Bank →',
        '  Replace in Databank swaps out the previous version of this bank automatically).',
        '- The graph folders are the curated truth; summaries/ (if present) is older raw material.',
        '- Re-generate the bank after editing the graph; do not hand-edit these files.',
        '',
    ].join('\n');
}

// ─── Public API ───────────────────────────────────────────────────────────

/**
 * Compile a Memory Bank from plain data.
 * @param {MemoryBankInput} input
 * @returns {BankFile[]} Bank-relative paths (README first), e.g. `character/sera.txt`.
 */
export function buildMemoryBank(input) {
    const include = new Set(input.include ?? GRAPH_FOLDERS);
    const graphFiles = buildGraphFiles(input.graph, { include, actNames: actNameMap(input.acts) });
    const summaryFiles = [...buildSummaryFiles(input, SUMMARY_KEYS.filter(k => include.has(k))).values()].flat();
    const files = [...graphFiles, ...summaryFiles];
    const readme = buildReadme(input, describeGraph(input.graph), files);
    return [{ path: 'README.txt', content: readme }, ...files];
}

/**
 * What the bank could contain right now — drives the panel checklist.
 * @param {Omit<MemoryBankInput, 'bankName'|'include'>} input
 * @returns {{stats: ReturnType<typeof describeGraph>, graph: FolderOption[], summaries: FolderOption[]}}
 */
export function listBankFolders(input) {
    const stats = describeGraph(input.graph);
    const unitOf = key => ({ timeline: 'event', clusters: 'group' }[key] ?? 'node');
    const graph = stats.folders.map(({ key, count }) => ({ key, count, unit: plural(count, unitOf(key)), hint: GRAPH_FOLDER_INFO[key] }));
    const summaries = [...buildSummaryFiles(input).entries()].map(([key, files]) =>
        ({ key, count: files.length, unit: plural(files.length, 'file'), hint: SUMMARY_INFO[key] }));
    return { stats, graph, summaries };
}
