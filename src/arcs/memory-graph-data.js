/**
 * @module memory-graph-data
 * @description Pure data builder for the Memory Graph (directed knowledge network).
 *
 * Turns ingested entries, acts and causal links into plain `{ nodes, edges, stats }`
 * objects. No jQuery, no DOM, no vis-network, no imports — so it can be unit tested
 * with plain Node. Styling lives in memory-graph-style.js, rendering in memory-graph.js.
 *
 * ## Node ids (stable across rebuilds)
 * - `loc:<normalised location>` — one per unique non-empty location
 * - `act:<act id>`              — one per act (cluster hub)
 * - `ent:<entry num>`           — one per entry (hidden unless the Entries filter is on)
 *
 * ## Edge kinds (all directed)
 * - `visited` act → location   (weight = entries of that act at that location)
 * - `travel`  location → location, following entry order when consecutive located
 *             entries change location (weight = number of transitions)
 * - `caused`  entry → entry from `state.causality` (shape: effectNum → [causeNum, ...])
 * - `at`      entry → its location
 * - `inAct`   entry → its act
 */

/** Entry text shown in an entry node's tooltip is cut to this many characters. */
const ENTRY_PREVIEW_CHARS = 160;

/**
 * Normalise a location for grouping: trim, collapse inner whitespace, lowercase.
 * @param {string} raw
 * @returns {string} Empty string when there is no usable location.
 */
export function normalizeLocationKey(raw) {
    return cleanLocationText(raw).toLowerCase();
}

/**
 * Display form of a location: trimmed with inner whitespace collapsed (case kept).
 * @param {string} raw
 * @returns {string}
 */
export function cleanLocationText(raw) {
    return String(raw ?? '').trim().replaceAll(/\s+/g, ' ');
}

/** @param {string} key */
export const locationNodeId = key => `loc:${key}`;
/** @param {number|string} id */
export const actNodeId = id => `act:${id}`;
/** @param {number|string} num */
export const entryNodeId = num => `ent:${num}`;

/**
 * Build the full Memory Graph from story data.
 *
 * @param {{ entries: Iterable<any>, acts: Iterable<any>, causality?: Object<number, number[]> }} data
 *   `causality` is `state.causality`: effectNum → [causeNum, ...]
 * @returns {{ nodes: any[], edges: any[], stats: Object<string, number> }}
 */
export function buildMemoryGraphData({ entries, acts, causality = {} }) {
    const sorted  = [...entries].filter(e => e && Number.isFinite(e.num)).sort((a, b) => a.num - b.num);
    const actById = new Map([...acts].map(a => [a.id, a]));

    const locations = collectLocations(sorted);
    const visited   = countVisits(sorted, actById);
    const travel    = countTravel(sorted);
    const causal    = collectCausalPairs(causality, new Set(sorted.map(e => e.num)));

    const nodes = [
        ...buildLocationNodes(locations, actById),
        ...buildActNodes(sorted, actById),
        ...buildEntryNodes(sorted, actById),
    ];
    const edges = [
        ...weightedEdges(visited, 'visited'),
        ...weightedEdges(travel, 'travel'),
        ...causal.map(([cause, effect]) => ({
            id: `cau:${cause}->${effect}`, kind: 'caused',
            from: entryNodeId(cause), to: entryNodeId(effect), weight: 1,
        })),
        ...buildEntryLinkEdges(sorted, actById),
    ];

    const stats = {
        entries:       sorted.length,
        located:       sorted.filter(e => normalizeLocationKey(e.location)).length,
        locations:     locations.size,
        acts:          actById.size,
        visitedEdges:  visited.size,
        travelEdges:   travel.size,
        transitions:   sumWeights(travel),
        causalLinks:   causal.length,
    };
    return { nodes, edges, stats };
}

/**
 * Keep only the node kinds switched on in `filters`, dropping edges whose ends are gone.
 *
 * @param {{ nodes: any[], edges: any[] }} graph
 * @param {{ location?: boolean, act?: boolean, entry?: boolean }} filters
 * @returns {{ nodes: any[], edges: any[] }}
 */
export function filterMemoryGraph(graph, filters) {
    const nodes = graph.nodes.filter(n => filters[n.kind] === true);
    const ids   = new Set(nodes.map(n => n.id));
    const edges = graph.edges.filter(e => ids.has(e.from) && ids.has(e.to));
    return { nodes, edges };
}

/**
 * Plan a location rename: which entries change, and whether it merges into an
 * existing location. Entries already at the target location are rewritten too, so a
 * merge ends with one consistent spelling.
 *
 * @param {Iterable<any>} entries
 * @param {string} oldKey - normalised key of the location being renamed
 * @param {string} newName - raw new display name
 * @returns {{ name: string, newKey: string, nums: number[], merged: boolean } | null} null when nothing would change
 */
export function planLocationRename(entries, oldKey, newName) {
    const name   = cleanLocationText(newName);
    const newKey = name.toLowerCase();
    if (!name || !oldKey) return null;
    const nums = [];
    let merged = false;
    for (const e of entries) {
        const key = normalizeLocationKey(e.location);
        if (key !== oldKey && key !== newKey) continue;
        if (key === newKey && key !== oldKey) merged = true;
        if (e.location !== name) nums.push(e.num);
    }
    return nums.length ? { name, newKey, nums, merged } : null;
}

// ─── Collectors ──────────────────────────────────────────────────────────────

/** Group entries by normalised location, remembering first display text and entry nums. */
function collectLocations(sorted) {
    const map = new Map();
    for (const e of sorted) {
        const key = normalizeLocationKey(e.location);
        if (!key) continue;
        if (!map.has(key)) map.set(key, { key, label: cleanLocationText(e.location), nums: [], actIds: new Set() });
        const loc = map.get(key);
        loc.nums.push(e.num);
        if (e.actId != null) loc.actIds.add(e.actId);
    }
    return map;
}

/** act → location visit counts, keyed "fromId|toId". */
function countVisits(sorted, actById) {
    const counts = new Map();
    for (const e of sorted) {
        const key = normalizeLocationKey(e.location);
        if (!key || !actById.has(e.actId)) continue;
        bump(counts, actNodeId(e.actId), locationNodeId(key));
    }
    return counts;
}

/** location → location transitions between consecutive located entries. */
function countTravel(sorted) {
    const counts = new Map();
    let prev = '';
    for (const e of sorted) {
        const key = normalizeLocationKey(e.location);
        if (!key) continue; // unknown location is not a move
        if (prev && prev !== key) bump(counts, locationNodeId(prev), locationNodeId(key));
        prev = key;
    }
    return counts;
}

/** Unique [cause, effect] pairs where both entries exist. */
function collectCausalPairs(causality, existing) {
    const pairs = [];
    const seen  = new Set();
    for (const [effectKey, causes] of Object.entries(causality ?? {})) {
        const effect = Number(effectKey);
        if (!existing.has(effect) || !Array.isArray(causes)) continue;
        for (const cause of causes) {
            const id = `${cause}->${effect}`;
            if (cause === effect || !existing.has(cause) || seen.has(id)) continue;
            seen.add(id);
            pairs.push([cause, effect]);
        }
    }
    return pairs;
}

function bump(counts, from, to) {
    const id = `${from}|${to}`;
    const cur = counts.get(id);
    if (cur) cur.weight++;
    else counts.set(id, { from, to, weight: 1 });
}

function sumWeights(counts) {
    let total = 0;
    for (const c of counts.values()) total += c.weight;
    return total;
}

// ─── Node / edge builders ────────────────────────────────────────────────────

function buildLocationNodes(locations, actById) {
    return [...locations.values()].map(loc => ({
        id:    locationNodeId(loc.key),
        kind:  'location',
        ref:   loc.key,
        label: loc.label,
        value: loc.nums.length,
        count: loc.nums.length,
        firstEntry: loc.nums[0],
        lastEntry:  loc.nums.at(-1),
        actNames: [...loc.actIds].map(id => actById.get(id)?.name).filter(Boolean),
    }));
}

function buildActNodes(sorted, actById) {
    return [...actById.values()].map(act => {
        const members = sorted.filter(e => e.actId === act.id);
        const places  = new Set(members.map(e => normalizeLocationKey(e.location)).filter(Boolean));
        return {
            id:    actNodeId(act.id),
            kind:  'act',
            ref:   act.id,
            label: act.name || `Act ${act.id}`,
            color: act.color?.bg || '#ae81ff',
            value: Math.max(members.length, 1),
            count: members.length,
            firstEntry: members[0]?.num,
            lastEntry:  members.at(-1)?.num,
            locationCount: places.size,
        };
    });
}

function buildEntryNodes(sorted, actById) {
    return sorted.map(e => {
        const text = String(e.content ?? '').replaceAll(/\s+/g, ' ').trim();
        return {
            id:    entryNodeId(e.num),
            kind:  'entry',
            ref:   e.num,
            label: `#${e.num}`,
            value: 1,
            count: 1,
            firstEntry: e.num,
            lastEntry:  e.num,
            actColor: actById.get(e.actId)?.color?.bg || '',
            location: cleanLocationText(e.location),
            date:     e.date || '',
            preview:  text.length > ENTRY_PREVIEW_CHARS ? text.slice(0, ENTRY_PREVIEW_CHARS - 1) + '…' : text,
        };
    });
}

function weightedEdges(counts, kind) {
    const prefix = kind === 'visited' ? 'vis' : 'trv';
    return [...counts.values()].map(c => ({
        id: `${prefix}:${c.from}->${c.to}`, kind, from: c.from, to: c.to, weight: c.weight,
    }));
}

function buildEntryLinkEdges(sorted, actById) {
    const edges = [];
    for (const e of sorted) {
        const key = normalizeLocationKey(e.location);
        if (key) edges.push({ id: `eloc:${e.num}`, kind: 'at', from: entryNodeId(e.num), to: locationNodeId(key), weight: 1 });
        if (actById.has(e.actId)) edges.push({ id: `eact:${e.num}`, kind: 'inAct', from: entryNodeId(e.num), to: actNodeId(e.actId), weight: 1 });
    }
    return edges;
}
