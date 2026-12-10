/**
 * Stylized 3D voxel hair and sculpted facial hair geometry builders.
 * Produces Minecraft Dungeons / collectible figurine silhouettes using
 * 3-tone directional region shading and deterministic per-character seeds.
 */

/**
 * @typedef {[number, number, number]} VoxelRot
 */

/**
 * @typedef {[number, number, number, number, number, number, VoxelRot?]} VoxelBoxSpec
 */

/**
 * @typedef {{ add: (...objs: any[]) => any }} VoxelGroup
 */

/**
 * @typedef {Object} VoxelHairColors
 * @property {string} [hair]
 * @property {string} [hair_style]
 * @property {string} [facial_hair]
 * @property {string} [accent]
 * @property {string} [shirt]
 */

/**
 * @typedef {Object} VoxelHairContext
 * @property {(w:number, h:number, d:number, color:string, x:number, y:number, z:number) => any} box
 * @property {(mesh:any, rot?:number[]) => any} rotBox
 * @property {(group:VoxelGroup, color:string, specs:VoxelBoxSpec[]) => void} boxes
 * @property {(hex:string, amt:number) => string} lighten
 * @property {(hex:string, amt:number) => string} darken
 * @property {(a:string, b:string, t:number) => string} mixColor
 * @property {(seedStr:string) => (() => number)} seededRnd
 * @property {{ HEAD?: number, [key: string]: number }} [Y]
 */

/**
 * @typedef {Object} HairPalette
 * @property {string} base
 * @property {string} topCol
 * @property {string} midCol
 * @property {string} napeCol
 * @property {string} accent
 */

// ─── Shared helpers ──────────────────────────────────────────────────────────

/**
 * Derive 3-tone directional shading colors and accent color from character spec.
 * @param {VoxelHairColors|undefined} colors
 * @param {VoxelHairContext} ctx
 * @returns {HairPalette}
 */
function _createPalette(colors, ctx) {
    const base = colors?.hair || '#6b4423';
    return {
        base,
        topCol:  ctx.lighten(base, 0.08),
        midCol:  ctx.darken(base, 0.05),
        napeCol: ctx.darken(base, 0.16),
        accent:  colors?.accent || '#c8a030',
    };
}

/**
 * Offset Y coordinates in a spec list when head Y differs from default 2.65.
 * @param {VoxelBoxSpec[]} specs
 * @param {number} dy
 * @returns {VoxelBoxSpec[]}
 */
function _shiftSpecs(specs, dy) {
    if (dy === 0) return specs;
    return specs.map(([w, h, d, x, y, z, rot]) => [w, h, d, x, y + dy, z, rot]);
}

/**
 * Place a batch of same-color voxel boxes using `ctx.boxes`.
 * @param {VoxelGroup} group
 * @param {VoxelHairContext} ctx
 * @param {string} color
 * @param {VoxelBoxSpec[]} specs
 * @param {number} [dy=0]
 */
function _addBoxes(group, ctx, color, specs, dy = 0) {
    ctx.boxes(group, color, _shiftSpecs(specs, dy));
}

/**
 * Place a single voxel box and apply rotation explicitly via `ctx.rotBox`.
 * @param {VoxelGroup} group
 * @param {VoxelHairContext} ctx
 * @param {string} color
 * @param {VoxelBoxSpec} spec
 * @param {number} [dy=0]
 */
function _addRotSpec(group, ctx, color, spec, dy = 0) {
    const [w, h, d, x, y, z, rot] = spec;
    const mesh = ctx.box(w, h, d, color, x, y + dy, z);
    group.add(rot ? ctx.rotBox(mesh, rot) : mesh);
}

/**
 * Place multiple rotated voxel boxes in the same color.
 * @param {VoxelGroup} group
 * @param {VoxelHairContext} ctx
 * @param {string} color
 * @param {VoxelBoxSpec[]} specs
 * @param {number} [dy=0]
 */
function _addRotList(group, ctx, color, specs, dy = 0) {
    for (const spec of specs) {
        _addRotSpec(group, ctx, color, spec, dy);
    }
}

// ─── Shared rounded crown dome ───────────────────────────────────────────────

/**
 * Build lower 5x5 dome skirt (`midCol`) and inner crown base (`topCol`).
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {() => number} rnd
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 */
function _addDomeBase(group, palette, rnd, ctx, dy) {
    /** @type {VoxelBoxSpec[]} */
    const midSpecs = [];
    /** @type {VoxelBoxSpec[]} */
    const topSpecs = [];
    for (let ix = 0; ix < 5; ix++) {
        for (let iz = 0; iz < 5; iz++) {
            const k = ix * 5 + iz;
            const x = -0.4 + ix * 0.2;
            const z = -0.4 + iz * 0.2;
            const w = 0.22 + iz * 0.005;
            const d = 0.22 + ix * 0.005;
            const q = Math.floor(rnd() * 5);
            const isEdge = ix === 0 || ix === 4 || iz === 0 || iz === 4;
            const minY = (isEdge ? 3.105 : 3.128) + k * 0.0009;
            const maxY = (isEdge ? 3.250 : 3.300) + k * 0.0015 + q * 0.0003;
            const spec = /** @type {VoxelBoxSpec} */ ([w, maxY - minY, d, x, (minY + maxY) * 0.5, z]);
            if (isEdge) {
                midSpecs.push(spec);
            } else {
                topSpecs.push(spec);
            }
        }
    }
    _addBoxes(group, ctx, palette.midCol, midSpecs, dy);
    _addBoxes(group, ctx, palette.topCol, topSpecs, dy);
}

/**
 * Build stepped upper 3x3 dome and rounded top crest (`topCol`).
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {() => number} rnd
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 */
function _addDomeCrest(group, palette, rnd, ctx, dy) {
    /** @type {VoxelBoxSpec[]} */
    const specs = [];
    for (let ix = 0; ix < 3; ix++) {
        for (let iz = 0; iz < 3; iz++) {
            const k = ix * 3 + iz;
            const minY = 3.238 + k * 0.0011;
            const maxY = 3.395 + k * 0.0019 + Math.floor(rnd() * 5) * 0.0003;
            specs.push([
                0.23 + iz * 0.006,
                maxY - minY,
                0.23 + ix * 0.006,
                -0.22 + ix * 0.22,
                (minY + maxY) * 0.5,
                -0.26 + iz * 0.22,
            ]);
        }
    }
    specs.push([0.47, 0.095, 0.43, 0.002, 3.425, -0.052]);
    _addBoxes(group, ctx, palette.topCol, specs, dy);
}

/**
 * Build temple wraps, crisp sideburns, back band, and tapered nape wrap.
 * Clears ears (`x: ±0.53, y: 2.52..2.72, z: -0.10..0.10`) with zero coplanar faces.
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 */
function _addSideAndNape(group, palette, ctx, dy) {
    /** @type {VoxelBoxSpec[]} */
    const midSpecs = [
        [1.04, 0.23, 0.14, 0, 3.015, -0.52],
    ];
    /** @type {VoxelBoxSpec[]} */
    const napeSpecs = [
        [0.30, 0.22, 0.13, -0.31, 2.775, -0.515],
        [0.36, 0.28, 0.14,  0,    2.74,  -0.525],
        [0.30, 0.22, 0.13,  0.31, 2.775, -0.515],
        [0.56, 0.15, 0.11,  0,    2.545, -0.512],
    ];
    for (const s of [-1, 1]) {
        midSpecs.push(
            [0.14, 0.27, 0.84, s * 0.525, 3.03, -0.04],
            [0.11, 0.26, 0.22, s * 0.515, 2.79,  0.28],
            [0.13, 0.31, 0.28, s * 0.522, 2.795, -0.28]
        );
        napeSpecs.push([0.09, 0.14, 0.14, s * 0.512, 2.615, 0.305]);
    }
    _addBoxes(group, ctx, palette.midCol, midSpecs, dy);
    _addBoxes(group, ctx, palette.napeCol, napeSpecs, dy);
}

/**
 * Shared rounded multi-step crown dome, sideburns, and nape wrap.
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {() => number} rnd
 * @param {VoxelHairContext} ctx
 * @param {number} [dy=0]
 */
function _addCrownDome(group, palette, rnd, ctx, dy = 0) {
    _addDomeBase(group, palette, rnd, ctx, dy);
    _addDomeCrest(group, palette, rnd, ctx, dy);
    _addSideAndNape(group, palette, ctx, dy);
}

// ─── Style silhouettes ───────────────────────────────────────────────────────

/**
 * Short hair: sculpted layered crown locks, stepped asymmetrical bangs, tapered nape.
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {() => number} _rnd
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 */
function _addShortHair(group, palette, _rnd, ctx, dy) {
    _addRotList(group, ctx, palette.topCol, [
        [0.24, 0.08, 0.28, -0.14, 3.43,  0.14, [0.06,  0.12,  0.08]],
        [0.22, 0.08, 0.26,  0.08, 3.42,  0.06, [0.04, -0.10, -0.06]],
    ], dy);
    _addBoxes(group, ctx, palette.midCol, [
        [0.24, 0.16, 0.14, -0.34, 3.01, 0.49],
        [0.22, 0.14, 0.13, -0.14, 3.04, 0.50],
        [0.18, 0.11, 0.12,  0.08, 3.07, 0.49],
        [0.26, 0.15, 0.13,  0.31, 3.02, 0.48],
    ], dy);
    _addRotSpec(group, ctx, palette.midCol, [0.18, 0.11, 0.10, -0.25, 2.97, 0.51, [0.06, 0.08, -0.18]], dy);
    _addBoxes(group, ctx, palette.napeCol, [
        [0.32, 0.14, 0.12, 0, 2.45, -0.52],
    ], dy);
}

/**
 * Scatter rotated micro-voxel curl cubes around a list of anchor coordinates.
 * @param {VoxelGroup} group
 * @param {VoxelHairContext} ctx
 * @param {() => number} rnd
 * @param {string} color
 * @param {[number, number, number][]} anchors
 * @param {{ min:number, span:number, sx?:number, sy?:number, sz?:number, rotAmt:number, dy:number }} cfg
 */
function _scatterCurls(group, ctx, rnd, color, anchors, cfg) {
    const { min, span, sx = 1, sy = 1, sz = 1, rotAmt, dy } = cfg;
    for (const [ax, ay, az] of anchors) {
        const base = min + rnd() * span;
        const rot = /** @type {VoxelRot} */ ([
            (rnd() - 0.5) * rotAmt,
            (rnd() - 0.5) * rotAmt * 1.2,
            (rnd() - 0.5) * rotAmt,
        ]);
        _addRotSpec(group, ctx, color, [
            base * sx,
            base * sy,
            base * sz,
            ax + (rnd() - 0.5) * 0.03,
            ay + (rnd() - 0.5) * 0.03,
            az + (rnd() - 0.5) * 0.03,
            rot,
        ], dy);
    }
}

/**
 * Curly / wavy hair: dense clusters of rotated micro-voxel curl cubes (0.16-0.22).
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {() => number} rnd
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 * @param {boolean} wavy
 */
function _addCurlyHair(group, palette, rnd, ctx, dy, wavy) {
    const rotAmt = wavy ? 0.34 : 0.52;
    const sx = wavy ? 1.12 : 1;
    const sy = wavy ? 0.90 : 1;
    /** @type {[number, number, number][]} */
    const crownAnchors = [
        [-0.34, 3.32,  0.30], [-0.11, 3.38,  0.32], [0.12, 3.38,  0.31], [0.34, 3.32,  0.29],
        [-0.36, 3.35,  0.05], [-0.12, 3.44,  0.08], [0.12, 3.44,  0.07], [0.36, 3.35,  0.04],
        [-0.34, 3.34, -0.20], [-0.11, 3.42, -0.18], [0.12, 3.42, -0.19], [0.34, 3.34, -0.21],
        [-0.24, 3.30, -0.38], [ 0.00, 3.35, -0.39], [0.24, 3.30, -0.38],
    ];
    /** @type {[number, number, number][]} */
    const midAnchors = [
        [-0.36, 3.01,  0.49], [-0.18, 3.05,  0.51], [0.00, 3.07, 0.52], [0.18, 3.05, 0.51], [0.36, 3.01, 0.49],
        [-0.53, 3.05,  0.30], [-0.54, 3.08,  0.02], [-0.53, 3.03, -0.26],
        [ 0.53, 3.05,  0.30], [ 0.54, 3.08,  0.02], [ 0.53, 3.03, -0.26],
        [-0.32, 3.02, -0.53], [-0.10, 3.04, -0.54], [ 0.11, 3.04, -0.54], [ 0.32, 3.02, -0.53],
    ];
    /** @type {[number, number, number][]} */
    const napeAnchors = [
        [-0.535, 2.79,  0.28], [-0.535, 2.80, -0.26],
        [ 0.535, 2.79,  0.28], [ 0.535, 2.80, -0.26],
        [-0.28,  2.73, -0.53], [ 0.00,  2.71, -0.54], [0.28, 2.73, -0.53],
    ];
    if (wavy) {
        napeAnchors.push([-0.34, 2.48, -0.54], [0.00, 2.45, -0.55], [0.34, 2.48, -0.54]);
    }
    _scatterCurls(group, ctx, rnd, palette.topCol, crownAnchors, { min: 0.17, span: 0.05, sx, sy, rotAmt, dy });
    _scatterCurls(group, ctx, rnd, palette.midCol, midAnchors, { min: 0.16, span: 0.05, sx, sy, rotAmt, dy });
    _scatterCurls(group, ctx, rnd, palette.napeCol, napeAnchors, { min: 0.16, span: 0.04, sx, sy, rotAmt, dy });
}

/**
 * Render one horizontal tier of the long back hair cascade.
 * @param {VoxelGroup} group
 * @param {VoxelHairContext} ctx
 * @param {HairPalette} palette
 * @param {() => number} rnd
 * @param {{ y:number, h:number, z:number, rx:number, taper:number, w:number, d:number, dy:number }} tier
 */
function _addLongBackTier(group, ctx, palette, rnd, tier) {
    const { y, h, z, rx, taper, w, d, dy } = tier;
    for (let i = 0; i < 5; i++) {
        const x = -0.36 + i * 0.18;
        const centerDrop = (2 - Math.abs(i - 2)) * taper;
        const strandH = h + centerDrop + Math.floor(rnd() * 4) * 0.008;
        const strandY = y - centerDrop * 0.45 + (i % 2) * 0.008;
        const rz = (i - 2) * 0.025;
        const zMid = z - (i % 2) * 0.014;
        const zNape = z + 0.055 - (i % 2) * 0.012;
        _addRotSpec(group, ctx, palette.midCol, [w, strandH, d, x, strandY, zMid, [rx, 0, rz]], dy);
        _addRotSpec(group, ctx, palette.napeCol, [w - 0.024, strandH * 0.84, d * 0.72, x, strandY - 0.012, zNape, [rx, 0, rz]], dy);
    }
}

/**
 * Long / flowing hair: parted swept bangs, shoulder-framing front locks, 3-tier flaring back cascade.
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {() => number} rnd
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 * @param {boolean} flowing
 */
function _addLongHair(group, palette, rnd, ctx, dy, flowing) {
    const rxBoost = flowing ? 0.03 : 0;
    const taper = flowing ? 0.07 : 0.045;
    _addRotList(group, ctx, palette.midCol, [
        [0.24, 0.14, 0.13, -0.28, 3.03, 0.49, [0.06,  0.10,  0.18]],
        [0.24, 0.14, 0.13,  0.28, 3.03, 0.49, [0.06, -0.10, -0.18]],
        [0.14, 0.13, 0.11, -0.40, 2.97, 0.47, [0.04,  0.14,  0.10]],
        [0.14, 0.13, 0.11,  0.40, 2.97, 0.47, [0.04, -0.14, -0.10]],
    ], dy);
    for (const s of [-1, 1]) {
        const sideFlare = flowing ? -s * 0.06 : -s * 0.025;
        _addRotSpec(group, ctx, palette.midCol, [0.15, 0.46, 0.18, s * 0.54,  2.68, 0.22, [0.04, 0, sideFlare]], dy);
        _addRotSpec(group, ctx, palette.midCol, [0.145, 0.32, 0.17, s * 0.54,  2.31, 0.29, [0.06, 0, sideFlare]], dy);
        _addRotSpec(group, ctx, palette.midCol, [0.13, 0.22, 0.13, s * 0.44,  2.02, 0.42, [0.05, 0, sideFlare]], dy);
        _addRotSpec(group, ctx, palette.napeCol, [0.12, 0.34, 0.14, s * 0.515, 2.32, 0.04, [0.03, 0, 0]], dy);
    }
    _addLongBackTier(group, ctx, palette, rnd, { y: 2.68, h: 0.50, z: -0.59, rx: 0.07 + rxBoost, taper: 0.02, w: 0.216, d: 0.142, dy });
    _addLongBackTier(group, ctx, palette, rnd, { y: 2.15, h: 0.56, z: -0.65, rx: 0.10 + rxBoost, taper: 0.03, w: 0.210, d: 0.138, dy });
    _addLongBackTier(group, ctx, palette, rnd, { y: 1.65, h: 0.46, z: -0.73, rx: 0.13 + rxBoost, taper, w: 0.202, d: 0.134, dy });
}

/**
 * Spiky hair: crown dome with angled wedge spikes radiating upward and outward.
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {() => number} _rnd
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 */
function _addSpikyHair(group, palette, _rnd, ctx, dy) {
    _addRotList(group, ctx, palette.topCol, [
        [0.18, 0.44, 0.20,  0.00, 3.53, -0.02, [-0.14,  0.12,  0.04]],
        [0.16, 0.36, 0.18, -0.22, 3.46,  0.16, [ 0.24, -0.15,  0.34]],
        [0.16, 0.36, 0.18,  0.22, 3.46,  0.16, [ 0.24,  0.15, -0.34]],
        [0.17, 0.38, 0.18, -0.24, 3.44, -0.24, [-0.32,  0.18,  0.30]],
        [0.17, 0.38, 0.18,  0.24, 3.44, -0.24, [-0.32, -0.18, -0.30]],
        [0.18, 0.35, 0.18,  0.00, 3.42, -0.36, [-0.46,  0.00,  0.00]],
    ], dy);
    _addRotList(group, ctx, palette.midCol, [
        [0.15, 0.32, 0.16, -0.53, 3.12,  0.10, [ 0.06,  0.00,  0.58]],
        [0.15, 0.32, 0.16,  0.53, 3.12,  0.10, [ 0.06,  0.00, -0.58]],
        [0.14, 0.28, 0.16, -0.52, 3.04, -0.30, [-0.36,  0.00,  0.46]],
        [0.14, 0.28, 0.16,  0.52, 3.04, -0.30, [-0.36,  0.00, -0.46]],
        [0.14, 0.20, 0.12, -0.28, 3.04,  0.50, [ 0.20,  0.10,  0.22]],
        [0.14, 0.19, 0.12,  0.04, 3.06,  0.51, [ 0.24, -0.08, -0.12]],
        [0.13, 0.19, 0.12,  0.30, 3.03,  0.49, [ 0.18, -0.12, -0.24]],
    ], dy);
    _addRotList(group, ctx, palette.napeCol, [
        [0.14, 0.26, 0.15, -0.26, 2.76, -0.54, [-0.52,  0.00,  0.24]],
        [0.15, 0.28, 0.15,  0.00, 2.72, -0.55, [-0.56,  0.00,  0.00]],
        [0.14, 0.26, 0.15,  0.26, 2.76, -0.54, [-0.52,  0.00, -0.24]],
    ], dy);
}

/**
 * Ponytail: pulled-back bangs, accent hair-tie at (0, 2.75, -0.54), 3-segment tail.
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {() => number} _rnd
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 */
function _addPonytailHair(group, palette, _rnd, ctx, dy) {
    _addRotList(group, ctx, palette.midCol, [
        [0.22, 0.13, 0.12, -0.26, 3.04, 0.49, [0.05,  0.10,  0.16]],
        [0.22, 0.13, 0.12,  0.26, 3.04, 0.49, [0.05, -0.10, -0.16]],
    ], dy);
    _addBoxes(group, ctx, palette.midCol, [
        [0.20, 0.18, 0.12, 0, 2.80, -0.52],
    ], dy);
    _addBoxes(group, ctx, palette.accent, [
        [0.28, 0.12, 0.15, 0, 2.75, -0.545],
    ], dy);
    _addRotList(group, ctx, palette.midCol, [
        [0.24, 0.44, 0.18, 0, 2.52, -0.635, [0.18, 0, 0]],
        [0.22, 0.46, 0.18, 0, 2.12, -0.71,  [0.22, 0, 0]],
    ], dy);
    _addRotSpec(group, ctx, palette.napeCol, [0.16, 0.36, 0.14, 0, 1.74, -0.79, [0.26, 0, 0]], dy);
}

/**
 * Bun: soft front wisps plus sculpted 2-tier upper-back bun with accent tie band.
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {() => number} _rnd
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 */
function _addBunHair(group, palette, _rnd, ctx, dy) {
    _addRotList(group, ctx, palette.midCol, [
        [0.15, 0.14, 0.10, -0.32, 3.02, 0.49, [0.06,  0.12,  0.22]],
        [0.15, 0.14, 0.10,  0.32, 3.02, 0.49, [0.06, -0.12, -0.22]],
        [0.10, 0.14, 0.10, -0.43, 2.96, 0.47, [0.04,  0.14,  0.12]],
        [0.10, 0.14, 0.10,  0.43, 2.96, 0.47, [0.04, -0.14, -0.12]],
    ], dy);
    _addBoxes(group, ctx, palette.midCol, [
        [0.42, 0.34, 0.34, 0, 3.30, -0.52],
    ], dy);
    _addBoxes(group, ctx, palette.topCol, [
        [0.30, 0.24, 0.24, 0, 3.45, -0.53],
    ], dy);
    _addBoxes(group, ctx, palette.napeCol, [
        [0.32, 0.14, 0.22, 0, 3.14, -0.55],
    ], dy);
    _addRotSpec(group, ctx, palette.accent, [0.45, 0.08, 0.24, 0, 3.174, -0.46, [-0.35, 0, 0]], dy);
}

/**
 * Braids: parted bangs plus twin stepped braided tails routed forward onto the chest.
 * Clears head, ears, arms (`slim..stocky`), and `stocky` torso front (`z = +0.341`).
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {() => number} _rnd
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 */
function _addBraidsHair(group, palette, _rnd, ctx, dy) {
    _addRotList(group, ctx, palette.midCol, [
        [0.24, 0.14, 0.13, -0.28, 3.04, 0.49, [0.05,  0.10,  0.14]],
        [0.24, 0.14, 0.13,  0.28, 3.04, 0.49, [0.05, -0.10, -0.14]],
    ], dy);
    /** @type {VoxelBoxSpec[]} */
    const midLinks = [];
    /** @type {VoxelBoxSpec[]} */
    const napeLinks = [];
    /** @type {VoxelBoxSpec[]} */
    const ties = [];
    for (const s of [-1, 1]) {
        midLinks.push(
            [0.14, 0.24, 0.14, s * 0.52,  2.76, 0.20,  [0.06,  0,         -s * 0.06]],
            [0.13, 0.22, 0.13, s * 0.515, 2.35, 0.47,  [0.12, -s * 0.15,  s * 0.10]],
            [0.13, 0.14, 0.12, s * 0.43,  2.07, 0.525, [0.08, -s * 0.12,  s * 0.14]],
            [0.12, 0.18, 0.12, s * 0.37,  1.83, 0.53,  [0.04, -s * 0.08,  0]]
        );
        napeLinks.push(
            [0.13, 0.20, 0.14, s * 0.515, 2.56, 0.34,  [0.16, -s * 0.18, -s * 0.08]],
            [0.13, 0.18, 0.13, s * 0.50,  2.18, 0.49,  [0.08, -s * 0.10,  s * 0.08]],
            [0.12, 0.18, 0.12, s * 0.39,  1.96, 0.53,  [0.06,  s * 0.10,  s * 0.06]],
            [0.09, 0.15, 0.09, s * 0.37,  1.61, 0.53,  [0.04,  0,          0]]
        );
        ties.push([0.136, 0.07, 0.136, s * 0.37, 1.72, 0.53]);
    }
    _addRotList(group, ctx, palette.midCol, midLinks, dy);
    _addRotList(group, ctx, palette.napeCol, napeLinks, dy);
    _addBoxes(group, ctx, palette.accent, ties, dy);
}

/**
 * Add dark inner hood rim (`napeCol`) and peeking hair fringe tufts underneath.
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 */
function _addHoodFringe(group, palette, ctx, dy) {
    _addBoxes(group, ctx, palette.napeCol, [
        [0.94, 0.10, 0.12,  0,     3.09, 0.48],
        [0.10, 0.78, 0.14, -0.515, 2.66, 0.37],
        [0.10, 0.78, 0.14,  0.515, 2.66, 0.37],
    ], dy);
    _addRotList(group, ctx, palette.midCol, [
        [0.22, 0.13, 0.10, -0.26, 2.99, 0.50, [0.08,  0.06, -0.14]],
        [0.18, 0.12, 0.10,  0.22, 3.00, 0.50, [0.08, -0.06,  0.12]],
        [0.09, 0.14, 0.08, -0.43, 2.96, 0.48, [0.04,  0.10,  0.10]],
        [0.09, 0.14, 0.08,  0.43, 2.96, 0.48, [0.04, -0.10, -0.10]],
    ], dy);
    _addRotSpec(group, ctx, palette.topCol, [0.18, 0.11, 0.10, -0.04, 3.02, 0.51, [0.10, 0, -0.08]], dy);
}

/**
 * Hooded: layered cloth cowl, dark inner rim (`napeCol`), angled brow peak, peeking fringe.
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {VoxelHairColors|undefined} colors
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 */
function _addHoodedHair(group, palette, colors, ctx, dy) {
    const hoodCol = colors?.accent || ctx.darken(colors?.shirt || '#2a3a5a', 0.12);
    const hoodLight = ctx.lighten(hoodCol, 0.07);
    const hoodDark = ctx.darken(hoodCol, 0.12);

    _addBoxes(group, ctx, hoodCol, [
        [1.16, 0.20, 1.12,  0,    3.23, -0.03],
        [0.18, 1.04, 0.88, -0.56, 2.65, -0.08],
        [0.18, 1.04, 0.88,  0.56, 2.65, -0.08],
    ], dy);
    _addBoxes(group, ctx, hoodLight, [[0.96, 0.12, 0.94, 0, 3.35, -0.06]], dy);
    _addBoxes(group, ctx, hoodDark, [
        [0.96, 1.06, 0.16, 0, 2.65, -0.55],
        [1.14, 0.08, 0.86, 0, 2.14, -0.06],
    ], dy);
    _addRotList(group, ctx, hoodCol, [
        [0.34, 0.13, 0.18, -0.32, 3.14, 0.50, [0.16,  0.08,  0.14]],
        [0.34, 0.13, 0.18,  0.32, 3.14, 0.50, [0.16, -0.08, -0.14]],
    ], dy);
    _addRotSpec(group, ctx, hoodLight, [0.42, 0.14, 0.22, 0, 3.16, 0.54, [0.22, 0, 0]], dy);
    _addRotSpec(group, ctx, hoodDark, [0.66, 0.22, 0.26, 0, 3.22, -0.60, [-0.28, 0, 0]], dy);
    _addHoodFringe(group, palette, ctx, dy);
}

/** @type {Record<string, (g:VoxelGroup, p:HairPalette, r:() => number, c:VoxelHairContext, dy:number) => void>} */
const _HAIR_BUILDERS = {
    short:    (g, p, r, c, dy) => _addShortHair(g, p, r, c, dy),
    curly:    (g, p, r, c, dy) => _addCurlyHair(g, p, r, c, dy, false),
    wavy:     (g, p, r, c, dy) => _addCurlyHair(g, p, r, c, dy, true),
    long:     (g, p, r, c, dy) => _addLongHair(g, p, r, c, dy, false),
    flowing:  (g, p, r, c, dy) => _addLongHair(g, p, r, c, dy, true),
    spiky:    (g, p, r, c, dy) => _addSpikyHair(g, p, r, c, dy),
    ponytail: (g, p, r, c, dy) => _addPonytailHair(g, p, r, c, dy),
    bun:      (g, p, r, c, dy) => _addBunHair(g, p, r, c, dy),
    braids:   (g, p, r, c, dy) => _addBraidsHair(g, p, r, c, dy),
};

// ─── Facial hair silhouettes ─────────────────────────────────────────────────

/**
 * Sculpted mustache sitting above the mouth (`y: 2.40, z: 0.51`).
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 * @param {boolean} [thick=false]
 */
function _addMustache(group, palette, ctx, dy, thick = false) {
    const z = thick ? 0.52 : 0.51;
    const h = thick ? 0.09 : 0.075;
    _addRotList(group, ctx, palette.midCol, [
        [0.12, 0.07, 0.07,  0,    2.42, z, [0,  0,     0]],
        [0.17, h,    0.08, -0.11, 2.40, z, [0,  0.06,  0.18]],
        [0.17, h,    0.08,  0.11, 2.40, z, [0, -0.06, -0.18]],
    ], dy);
    _addRotList(group, ctx, palette.napeCol, [
        [0.11, 0.06, 0.07, -0.22, 2.38, z - 0.01, [0,  0.12,  0.30]],
        [0.11, 0.06, 0.07,  0.22, 2.38, z - 0.01, [0, -0.12, -0.30]],
    ], dy);
}

/**
 * Stubble: crisp deterministic micro-tufts along jaw, chin, and cheeks.
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {() => number} rnd
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 */
function _addStubble(group, palette, rnd, ctx, dy) {
    /** @type {VoxelBoxSpec[]} */
    const midTufts = [];
    /** @type {VoxelBoxSpec[]} */
    const napeTufts = [
        [0.11, 0.048, 0.04, -0.20, 2.255, 0.488],
        [0.14, 0.048, 0.04,  0.00, 2.205, 0.488],
        [0.11, 0.048, 0.04,  0.20, 2.255, 0.488],
    ];
    for (let i = 0; i < 4; i++) {
        midTufts.push([
            0.09 + rnd() * 0.04,
            0.045,
            0.05,
            -0.27 + i * 0.18,
            2.23 + rnd() * 0.05,
            0.49 + (i % 2) * 0.004,
        ]);
    }
    for (const s of [-1, 1]) {
        napeTufts.push([0.08, 0.10, 0.16, s * 0.48, 2.32, 0.34]);
    }
    _addBoxes(group, ctx, palette.midCol, midTufts, dy);
    _addBoxes(group, ctx, palette.napeCol, napeTufts, dy);
}

/**
 * Goatee: mustache plus mouth-corner connectors and sculpted chin point.
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {() => number} _rnd
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 */
function _addGoatee(group, palette, _rnd, ctx, dy) {
    _addMustache(group, palette, ctx, dy, false);
    _addBoxes(group, ctx, palette.midCol, [
        [0.07, 0.14, 0.07, -0.16, 2.31, 0.50],
        [0.07, 0.14, 0.07,  0.16, 2.31, 0.50],
        [0.26, 0.14, 0.10,  0,    2.21, 0.50],
    ], dy);
    _addBoxes(group, ctx, palette.napeCol, [
        [0.20, 0.14, 0.16, 0, 2.11, 0.44],
    ], dy);
}

/**
 * Beard: mustache, wrapping cheek sidebars, stepped jawline, and chin block.
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {() => number} rnd
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 */
function _addBeard(group, palette, rnd, ctx, dy) {
    _addMustache(group, palette, ctx, dy, false);
    /** @type {VoxelBoxSpec[]} */
    const midSpecs = [
        [0.32, 0.13, 0.12,  0,    2.17, 0.505],
        [0.10, 0.26, 0.24, -0.48, 2.32, 0.32],
        [0.10, 0.26, 0.24,  0.48, 2.32, 0.32],
    ];
    for (let i = 0; i < 5; i++) {
        const even = i % 2 === 0;
        const minY = 2.162 + i * 0.0021;
        const maxY = 2.305 + i * 0.0031 + Math.floor(rnd() * 4) * 0.0005;
        midSpecs.push([
            0.18 + rnd() * 0.05,
            maxY - minY,
            even ? 0.10 : 0.115,
            -0.34 + i * 0.17,
            (minY + maxY) * 0.5,
            even ? 0.485 : 0.495,
        ]);
    }
    _addBoxes(group, ctx, palette.midCol, midSpecs, dy);
    _addBoxes(group, ctx, palette.napeCol, [
        [0.48,  0.14, 0.20,  0,     2.12, 0.42],
        [0.088, 0.18, 0.16, -0.482, 2.48, 0.34],
        [0.088, 0.18, 0.16,  0.482, 2.48, 0.34],
    ], dy);
}

/**
 * Full beard: thick dwarf/warrior multi-tier beard cascade clearing the chest.
 * @param {VoxelGroup} group
 * @param {HairPalette} palette
 * @param {() => number} rnd
 * @param {VoxelHairContext} ctx
 * @param {number} dy
 */
function _addFullBeard(group, palette, rnd, ctx, dy) {
    _addMustache(group, palette, ctx, dy, true);
    /** @type {VoxelBoxSpec[]} */
    const midSpecs = [
        [0.78, 0.22, 0.16,  0,    2.22,  0.49],
        [0.52, 0.23, 0.14,  0,    2.045, 0.45],
        [0.12, 0.34, 0.30, -0.49, 2.38,  0.29],
        [0.12, 0.34, 0.30,  0.49, 2.38,  0.29],
        [0.17, 0.21, 0.15, -0.38, 2.245, 0.462],
        [0.17, 0.21, 0.15,  0.38, 2.245, 0.462],
    ];
    for (let i = 0; i < 4; i++) {
        const even = i % 2 === 0;
        midSpecs.push([
            0.18,
            0.12 + rnd() * 0.04,
            even ? 0.088 : 0.096,
            -0.27 + i * 0.18,
            2.16 + i * 0.005,
            even ? 0.532 : 0.54,
        ]);
    }
    _addBoxes(group, ctx, palette.midCol, midSpecs, dy);
    _addBoxes(group, ctx, palette.napeCol, [
        [0.62, 0.18, 0.14, 0, 2.09, 0.36],
        [0.30, 0.16, 0.13, 0, 1.88, 0.47],
    ], dy);
}

/** @type {Record<string, (g:VoxelGroup, p:HairPalette, r:() => number, c:VoxelHairContext, dy:number) => void>} */
const _FACIAL_BUILDERS = {
    stubble:    _addStubble,
    mustache:   (g, p, _r, c, dy) => _addMustache(g, p, c, dy, false),
    goatee:     _addGoatee,
    beard:      _addBeard,
    full_beard: _addFullBeard,
};

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Add sculpted 3D voxel hair to `group` using 3-tone directional shading.
 * @param {VoxelGroup} group
 * @param {VoxelHairColors|undefined} colors
 * @param {VoxelHairContext} ctx
 */
export function addVoxelHair(group, colors, ctx) {
    const style = (colors?.hair_style ?? 'short').toLowerCase();
    if (style === 'bald') return;

    const palette = _createPalette(colors, ctx);
    const rnd = ctx.seededRnd(`${palette.base}|${style}`);
    const dy = (ctx?.Y?.HEAD ?? 2.65) - 2.65;

    if (style === 'hooded') {
        _addHoodedHair(group, palette, colors, ctx, dy);
        return;
    }

    _addCrownDome(group, palette, rnd, ctx, dy);
    const buildStyle = _HAIR_BUILDERS[style] ?? _HAIR_BUILDERS.short;
    buildStyle(group, palette, rnd, ctx, dy);
}

/**
 * Add sculpted 3D voxel facial hair to `group` for humanoid characters.
 * @param {VoxelGroup} group
 * @param {VoxelHairColors|undefined} colors
 * @param {string|undefined} template
 * @param {VoxelHairContext} ctx
 */
export function addVoxelFacialHair(group, colors, template, ctx) {
    if (template === 'anthro_biped' || !colors?.facial_hair) return;
    const kind = colors.facial_hair.toLowerCase();
    if (kind === 'none') return;

    const buildFacial = _FACIAL_BUILDERS[kind];
    if (!buildFacial) return;

    const palette = _createPalette(colors, ctx);
    const rnd = ctx.seededRnd(`${palette.base}|facial|${kind}`);
    const dy = (ctx?.Y?.HEAD ?? 2.65) - 2.65;
    buildFacial(group, palette, rnd, ctx, dy);
}
