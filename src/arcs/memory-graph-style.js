/**
 * @module memory-graph-style
 * @description Turns the semantic Memory Graph data (memory-graph-data.js) into
 * vis-network node/edge objects, and holds the network options.
 *
 * Look: dark canvas, glowing Monokai nodes (coloured shadows), curved translucent
 * edges that light up on hover/select, bold labels with a dark outline.
 * Pure functions only — no DOM, no vis global.
 */

/** Monokai accents used per node / edge kind. Acts keep their own colour. */
export const MG_COLORS = Object.freeze({
    bg:       '#1a1b16',
    text:     '#f8f8f2',
    muted:    '#75715e',
    location: '#66d9e8',
    entry:    '#fd971f',
    travel:   '#a6e22e',
    caused:   '#f92672',
    inAct:    '#ae81ff',
});

const FONT_FACE = "'JetBrains Mono', 'Fira Code', Consolas, monospace";

/**
 * "#rrggbb" + alpha → "rgba(r,g,b,a)". Falls back to the input for other formats.
 * @param {string} hex
 * @param {number} alpha
 * @returns {string}
 */
export function withAlpha(hex, alpha) {
    const m = /^#([0-9a-f]{6})$/i.exec(String(hex ?? '').trim());
    if (!m) return hex;
    const n = Number.parseInt(m[1], 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** Plain-text tooltip lines for a node (vis renders string titles as text, not HTML). */
function nodeTooltip(n) {
    const span = n.firstEntry === n.lastEntry ? `#${n.firstEntry}` : `#${n.firstEntry} → #${n.lastEntry}`;
    if (n.kind === 'location') {
        const acts = n.actNames.length ? `\nActs: ${n.actNames.join(', ')}` : '';
        return `📍 ${n.label}\nVisits: ${n.count}\nFirst / last: ${span}${acts}\n\nDouble-click to rename`;
    }
    if (n.kind === 'act') {
        const range = n.count ? `\nEntries: ${span}` : '';
        return `🎭 ${n.label}\n${n.count} entr${n.count === 1 ? 'y' : 'ies'} · ${n.locationCount} location(s)${range}\n\nDouble-click to rename`;
    }
    const meta = [n.date, n.location].filter(Boolean).map(s => `\n${s}`).join('');
    return `📝 Entry #${n.ref}${meta}\n\n${n.preview || '(empty)'}\n\nDouble-click to edit`;
}

function nodeColor(n) {
    if (n.kind === 'act') return n.color;
    if (n.kind === 'entry') return n.actColor || MG_COLORS.entry;
    return MG_COLORS.location;
}

/**
 * Map one semantic node to a vis-network node.
 * @param {any} n
 * @returns {any}
 */
export function toVisNode(n) {
    const c = nodeColor(n);
    const isAct = n.kind === 'act';
    return {
        id:    n.id,
        label: n.label,
        title: nodeTooltip(n),
        value: n.kind === 'entry' ? 1 : n.value,
        shape: isAct ? 'hexagon' : 'dot',
        group: n.kind,
        borderWidth: isAct ? 4 : 2,
        borderWidthSelected: isAct ? 6 : 4,
        color: {
            background: withAlpha(c, isAct ? 0.85 : 0.75),
            border:     c,
            highlight:  { background: c, border: '#ffffff' },
            hover:      { background: c, border: '#ffffff' },
        },
        shadow: { enabled: true, color: withAlpha(c, 0.85), size: isAct ? 28 : 18, x: 0, y: 0 },
        font: {
            color: MG_COLORS.text,
            size:  isAct ? 18 : 14,
            face:  FONT_FACE,
            strokeWidth: 5,
            strokeColor: MG_COLORS.bg,
        },
    };
}

/** Edge colour per kind (acts' "visited" edges take the act colour). */
function edgeBaseColor(e, actColors) {
    if (e.kind === 'visited') return actColors.get(e.from) || MG_COLORS.inAct;
    if (e.kind === 'at') return MG_COLORS.location;
    return MG_COLORS[e.kind] || MG_COLORS.muted;
}

const EDGE_LABELS = {
    visited: 'visited', travel: 'travelled to', caused: 'caused', at: 'happens at', inAct: 'belongs to',
};

/**
 * Map one semantic edge to a vis-network edge.
 * @param {any} e
 * @param {Map<string, string>} actColors - act node id → colour
 * @param {Map<string, string>} labels - node id → label (for tooltips)
 * @returns {any}
 */
export function toVisEdge(e, actColors, labels) {
    const c = edgeBaseColor(e, actColors);
    const faint = e.kind === 'at' || e.kind === 'inAct';
    const times = e.weight > 1 ? ` (${e.weight}×)` : '';
    return {
        id:    e.id,
        from:  e.from,
        to:    e.to,
        title: `${labels.get(e.from) ?? e.from} → ${EDGE_LABELS[e.kind]} → ${labels.get(e.to) ?? e.to}${times}`,
        width: Math.min(1 + Math.log2(e.weight) * 1.4, 7),
        dashes: e.kind === 'caused' ? [6, 5] : false,
        arrows: { to: { enabled: !faint, scaleFactor: 0.6 } },
        color: { color: withAlpha(c, faint ? 0.18 : 0.38), highlight: c, hover: c, inherit: false },
        smooth: e.kind === 'travel' ? { enabled: true, type: 'curvedCW', roundness: 0.22 } : { enabled: true, type: 'continuous', roundness: 0.35 },
    };
}

/**
 * Convert a filtered semantic graph to vis items.
 * @param {{ nodes: any[], edges: any[] }} graph
 * @returns {{ nodes: any[], edges: any[] }}
 */
export function toVisItems(graph) {
    const actColors = new Map(graph.nodes.filter(n => n.kind === 'act').map(n => [n.id, n.color]));
    const labels    = new Map(graph.nodes.map(n => [n.id, n.label]));
    return {
        nodes: graph.nodes.map(toVisNode),
        edges: graph.edges.map(e => toVisEdge(e, actColors, labels)),
    };
}

/**
 * vis-network options. Stabilisation is off so the first layout is visible:
 * nodes start bunched at the centre and burst outward, then settle.
 * @returns {any}
 */
export function buildNetworkOptions() {
    return {
        autoResize: true,
        width:  '100%',
        height: '100%',
        nodes: {
            scaling: { min: 10, max: 48, label: { enabled: true, min: 12, max: 24, drawThreshold: 5, maxVisible: 30 } },
        },
        edges: {
            selectionWidth: w => w + 2,
            hoverWidth:     w => w + 1.5,
        },
        physics: {
            enabled: true,
            solver: 'forceAtlas2Based',
            forceAtlas2Based: {
                gravitationalConstant: -90,
                centralGravity: 0.012,
                springLength: 120,
                springConstant: 0.07,
                damping: 0.42,
                avoidOverlap: 0.6,
            },
            maxVelocity: 120,
            minVelocity: 0.35,
            timestep: 0.45,
            stabilization: { enabled: false },
        },
        interaction: {
            hover: true,
            tooltipDelay: 120,
            multiselect: false,
            navigationButtons: false,
            keyboard: false,
        },
        layout: { improvedLayout: false },
    };
}
