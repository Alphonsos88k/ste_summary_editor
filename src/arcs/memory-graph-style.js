/**
 * @module memory-graph-style
 * @description Turns `state.memoryGraph` (memory-graph-model.js) into vis-network node/edge
 * objects, and holds the network options.
 *
 * Look: dark canvas, nodes glow in their category colour, uncategorised nodes are faded
 * grey without glow, unlinked nodes are slightly dimmer (only linked nodes get exported),
 * Shapes: Entry-category nodes are hexagons, uncategorised nodes are squares, everything
 * else is a round dot; all borders are solid. Labels show the node's title only; the body
 * text is in the hover tooltip and the editor. Edges are curved directed arrows with their
 * relationship label drawn on the line.
 * Pure functions only — no DOM, no vis global.
 */

export const MG_COLORS = Object.freeze({
    bg:    '#1a1b16',
    text:  '#f8f8f2',
    muted: '#75715e',
    edgeText: '#e6e6dc',
});

/** Synthetic category id used by the toolbar pills for nodes without a category. */
export const UNCATEGORIZED = '__none__';

const FONT_FACE = "'JetBrains Mono', 'Fira Code', Consolas, monospace";
const REF_NAMES = { entry: 'Entry', location: 'Location', act: 'Act' };
const TOOLTIP_TEXT_MAX = 420;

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

/** Human-readable source of a story node, e.g. "Entry #12". */
export function describeRef(ref) {
    if (!ref) return '';
    return ref.type === 'entry' ? `Entry #${ref.key}` : `${REF_NAMES[ref.type]} "${ref.key}"`;
}

/** Plain-text tooltip (vis renders string titles as text, not HTML). */
function nodeTooltip(n, cat, degree) {
    const text = n.text.length > TOOLTIP_TEXT_MAX ? n.text.slice(0, TOOLTIP_TEXT_MAX - 1) + '…' : n.text;
    const lines = [n.label || '(unnamed)', cat ? `[${cat.name}]` : '[no category]'];
    if (text && text !== n.label) lines.push('', text);
    if (n.ref) lines.push('', `From story: ${describeRef(n.ref)}`);
    if (!degree) lines.push('', 'Not linked yet — only linked nodes are exported');
    lines.push('', 'Double-click to edit · right-click for options · Shift+drag to link');
    return lines.join('\n');
}

/** vis shape for a node: hexagon for the Entry category, square when uncategorised. */
export function nodeShape(cat) {
    if (!cat) return 'square';
    return cat.id === 'entry' ? 'hexagon' : 'dot';
}

/** Node colour: an act story node in the Act category takes its act's own colour. */
function nodeColor(n, cat, actColors) {
    if (!cat) return MG_COLORS.muted;
    if (n.ref?.type === 'act' && cat.id === 'act' && actColors.get(n.ref.key)) return actColors.get(n.ref.key);
    return cat.color;
}

/**
 * Map one model node to a vis-network node.
 * @param {any} n
 * @param {any|null} cat
 * @param {number} degree - number of edges touching it
 * @param {Map<string, string>} actColors - act id (string) → act colour
 */
export function toVisNode(n, cat, degree, actColors) {
    const c = nodeColor(n, cat, actColors);
    const linked = degree > 0;
    let opacity = linked ? 1 : 0.78;
    if (!cat) opacity = linked ? 0.6 : 0.45;
    return {
        id:    n.id,
        label: n.label || '(unnamed)',
        title: nodeTooltip(n, cat, degree),
        value: 1 + degree,
        shape: nodeShape(cat),
        opacity,
        borderWidth: 2.5,
        borderWidthSelected: 4,
        color: {
            background: withAlpha(c, cat ? 0.78 : 0.4),
            border:     c,
            highlight:  { background: c, border: '#ffffff' },
            hover:      { background: c, border: '#ffffff' },
        },
        shadow: cat
            ? { enabled: true, color: withAlpha(c, linked ? 0.85 : 0.5), size: linked ? 20 : 10, x: 0, y: 0 }
            : { enabled: false },
        font: { color: cat ? MG_COLORS.text : '#a59f85', size: 13, face: FONT_FACE, strokeWidth: 5, strokeColor: MG_COLORS.bg },
    };
}

/**
 * Map one model edge to a vis-network edge.
 * @param {any} e
 * @param {string} color - colour of the source node
 * @param {Map<string, string>} labels - node id → label (tooltips)
 */
export function toVisEdge(e, color, labels) {
    const rel = e.label || 'linked to';
    return {
        id:    e.id,
        from:  e.from,
        to:    e.to,
        label: e.label || undefined,
        title: `${labels.get(e.from) ?? '?'} → ${rel} → ${labels.get(e.to) ?? '?'}\n\nRight-click to edit or remove`,
        width: 1.6,
        arrows: { to: { enabled: true, scaleFactor: 0.65 } },
        color: { color: withAlpha(color, 0.55), highlight: color, hover: color, inherit: false },
        font: {
            color: MG_COLORS.edgeText, size: 11, face: FONT_FACE, strokeWidth: 0,
            background: 'rgba(26,27,22,0.88)', align: 'middle',
        },
        smooth: { enabled: true, type: 'curvedCW', roundness: 0.18 },
    };
}

/**
 * Visible vis items for the graph. Nodes whose category (or UNCATEGORIZED) is in `hidden`
 * are left out, together with their edges.
 * @param {any} graph - state.memoryGraph
 * @param {Set<string>} hidden
 * @param {Map<string, string>} actColors
 * @returns {{ nodes: any[], edges: any[] }}
 */
export function toVisItems(graph, hidden, actColors) {
    const cats = new Map(graph.categories.map(c => [c.id, c]));
    const degree = new Map();
    for (const e of graph.edges) {
        degree.set(e.from, (degree.get(e.from) ?? 0) + 1);
        degree.set(e.to, (degree.get(e.to) ?? 0) + 1);
    }
    const shown = graph.nodes.filter(n => !hidden.has(n.categoryId ?? UNCATEGORIZED));
    const ids = new Set(shown.map(n => n.id));
    const nodes = shown.map(n => toVisNode(n, cats.get(n.categoryId) ?? null, degree.get(n.id) ?? 0, actColors));
    const colorOf = new Map(nodes.map(v => [v.id, v.color.border]));
    const labels = new Map(graph.nodes.map(n => [n.id, n.label || '(unnamed)']));
    const edges = graph.edges
        .filter(e => ids.has(e.from) && ids.has(e.to))
        .map(e => toVisEdge(e, colorOf.get(e.from), labels));
    return { nodes, edges };
}

/**
 * vis-network options. Stabilisation is off so a layout run is visible (burst from the
 * centre); physics starts disabled and memory-graph-layout.js switches it on when needed.
 * @returns {any}
 */
export function buildNetworkOptions() {
    return {
        autoResize: true,
        width:  '100%',
        height: '100%',
        nodes: {
            scaling: { min: 10, max: 30, label: { enabled: true, min: 12, max: 18, drawThreshold: 5, maxVisible: 26 } },
        },
        edges: {
            selectionWidth: w => w + 2,
            hoverWidth:     w => w + 1.5,
        },
        physics: {
            enabled: false,
            solver: 'forceAtlas2Based',
            forceAtlas2Based: {
                gravitationalConstant: -90,
                centralGravity: 0.012,
                springLength: 130,
                springConstant: 0.06,
                damping: 0.42,
                avoidOverlap: 0.6,
            },
            maxVelocity: 120,
            minVelocity: 0.4,
            timestep: 0.45,
            stabilization: { enabled: false },
        },
        interaction: {
            hover: true,
            tooltipDelay: 160,
            multiselect: false,
            navigationButtons: false,
            keyboard: false,
        },
        layout: { improvedLayout: false },
    };
}
