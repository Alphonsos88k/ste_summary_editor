/**
 * @module memory-bank-places
 * @description Builds the Memory Bank `summaries/locations.txt` (per-location current
 * status, newest fact wins) and `summaries/relationships.txt` (causal chains).
 *
 * Pure — no jQuery, DOM or SillyTavern access.
 */

import { oneLine, snippet } from './memory-bank-utils.js';

/**
 * @typedef {{num: number, content: string, date: string, time: string, location: string, actId: number|null, act: string}} BankEntry
 */

/**
 * Group chronologically-sorted entries by location (case-insensitive).
 * @param {BankEntry[]} ordered
 * @returns {Array<{name: string, visits: number, first: BankEntry, last: BankEntry, lastIdx: number}>}
 */
function groupByLocation(ordered) {
    const groups = new Map();
    ordered.forEach((entry, idx) => {
        const name = oneLine(entry.location);
        if (!name) return;
        const key = name.toLowerCase();
        const group = groups.get(key) ?? { name, visits: 0, first: entry, last: entry, lastIdx: idx };
        group.visits++;
        group.last = entry;
        group.lastIdx = idx;
        group.name = name; // newest spelling wins too
        groups.set(key, group);
    });
    return [...groups.values()].sort((a, b) => b.lastIdx - a.lastIdx);
}

/** `03/04/24 09:00 AM` style stamp for an entry, or '' if it has neither. */
function whenOf(entry) {
    return [entry.date, entry.time].filter(Boolean).join(' ');
}

/**
 * Build `locations.txt` — one block per place, most recently visited first.
 * @param {BankEntry[]} ordered - Entries in chronological order.
 * @returns {string|null} File content, or null when no entry has a location.
 */
export function buildLocationsFile(ordered) {
    const groups = groupByLocation(ordered);
    if (groups.length === 0) return null;
    const unplaced = ordered.filter(e => !oneLine(e.location)).length;
    const lines = [
        'LOCATIONS — current status of each place (newest fact wins)',
        `${groups.length} location(s), most recently visited first. Entries with no location: ${unplaced}.`,
    ];
    for (const g of groups) {
        const when = whenOf(g.last);
        const whenText = when ? ' (' + when + ')' : '';
        lines.push(
            '',
            `== ${g.name} ==`,
            `Visits: ${g.visits} · First seen: #${g.first.num} · Last seen: #${g.last.num}${whenText}`,
            `Current status (from #${g.last.num}): ${snippet(g.last.content, 320)}`,
        );
    }
    return lines.join('\n') + '\n';
}

// ─── Causal chains ────────────────────────────────────────────────────────

/**
 * Turn `causality` (effect → [causes]) into a cause → effects adjacency map,
 * dropping self-links, duplicates and links to entries that no longer exist.
 * @param {Record<number, number[]>} causality
 * @param {Set<number>} existing - Entry numbers that exist.
 */
function buildCausalGraph(causality, existing) {
    const out = new Map();
    const indeg = new Map();
    let edgeCount = 0;
    for (const [effectKey, causes] of Object.entries(causality ?? {})) {
        const effect = Number(effectKey);
        if (!existing.has(effect) || !Array.isArray(causes)) continue;
        for (const cause of new Set(causes.map(Number))) {
            if (cause === effect || !existing.has(cause)) continue;
            if (!out.has(cause)) out.set(cause, []);
            out.get(cause).push(effect);
            indeg.set(effect, (indeg.get(effect) ?? 0) + 1);
            edgeCount++;
        }
    }
    for (const list of out.values()) list.sort((a, b) => a - b);
    return { out, indeg, edgeCount };
}

/**
 * Split the graph into maximal straight chains: a chain only passes through an
 * entry with exactly one cause and one effect. Every link appears exactly once,
 * so branching stories stay bounded; pure loops come out as `#a → … → #a`.
 * @returns {number[][]}
 */
function decomposeChains(out, indeg) {
    const used = new Set();
    const isPassThrough = n => (indeg.get(n) ?? 0) === 1 && (out.get(n)?.length ?? 0) === 1;
    const walk = (start, next) => {
        const chain = [start, next];
        used.add(`${start}>${next}`);
        let cur = next;
        while (isPassThrough(cur) && !used.has(`${cur}>${out.get(cur)[0]}`)) {
            const nx = out.get(cur)[0];
            used.add(`${cur}>${nx}`);
            chain.push(nx);
            cur = nx;
        }
        return chain;
    };
    const nodes = [...out.keys()].sort((a, b) => a - b);
    const chains = [];
    const startFrom = (onlyBranchPoints) => {
        for (const n of nodes) {
            if (onlyBranchPoints && isPassThrough(n)) continue;
            for (const m of out.get(n)) if (!used.has(`${n}>${m}`)) chains.push(walk(n, m));
        }
    };
    startFrom(true);   // chains starting at roots / branch points
    startFrom(false);  // whatever is left is a closed loop
    return chains;
}

/**
 * Build `relationships.txt` — causal links as readable `#A → #B` chains.
 * @param {Record<number, number[]>} causality - effect → [causes].
 * @param {Map<number, BankEntry>} byNum
 * @returns {string|null} File content, or null when there are no valid links.
 */
export function buildRelationshipsFile(causality, byNum) {
    const { out, indeg, edgeCount } = buildCausalGraph(causality, new Set(byNum.keys()));
    if (edgeCount === 0) return null;
    const chains = decomposeChains(out, indeg);
    const lines = [
        'RELATIONSHIPS — cause → effect chains between story entries',
        `${edgeCount} causal link(s) in ${chains.length} chain(s). Read "#A → #B" as "#A led to #B".`,
    ];
    chains.forEach((chain, i) => {
        const path = chain.map(n => '#' + n).join(' → ');
        lines.push('', `Chain ${i + 1}: ${path}`);
        for (const n of new Set(chain)) {
            const e = byNum.get(n);
            const actTag = e.act ? ' [' + e.act + ']' : '';
            lines.push(`  #${n}${actTag} — ${snippet(e.content, 140)}`);
        }
    });
    return lines.join('\n') + '\n';
}
