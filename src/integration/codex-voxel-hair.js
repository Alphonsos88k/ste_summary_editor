/**
 * Stylized 3D voxel hair and sculpted facial hair geometry builders.
 * Produces Minecraft Dungeons / collectible figurine silhouettes using
 * 3-tone directional region shading, LOD tier differentiation, and
 * deterministic per-character seeds.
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
 * @typedef {'minimum'|'medium'|'high'} VoxelTier
 */

/**
 * @typedef {{ x: number[], y: number[], z: number[] }} PlaneTracker
 */

/**
 * @typedef {{ dx: number, dy: number, dz: number }} NudgeDir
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

/**
 * @typedef {Object} HairBuildOpts
 * @property {HairPalette} palette
 * @property {() => number} rnd
 * @property {VoxelHairContext} ctx
 * @property {number} dy
 * @property {VoxelTier} tier
 * @property {PlaneTracker} planes
 */

/**
 * @typedef {{ pos: [number, number, number], zone: 'crown'|'front'|'temple'|'rear'|'style' }} ReliefSlot
 */

// ─── Shared helpers ──────────────────────────────────────────────────────────

/**
 * Normalize tier string to a supported voxel LOD level.
 * @param {string|undefined} tier
 * @returns {VoxelTier}
 */
function _normalizeTier(tier) {
    if (tier === 'minimum' || tier === 'medium' || tier === 'high') return tier;
    return 'high';
}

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
 * Initialize face-plane tracker seeded with the base head cube and ear planes
 * in unshifted (`dy = 0`) space to prevent coplanar Z-fighting.
 * @returns {PlaneTracker}
 */
function _createPlaneTracker() {
    return {
        x: [-0.5, 0.5, -0.57, -0.49, 0.49, 0.57],
        y: [2.15, 3.15, 2.52, 2.72],
        z: [-0.5, 0.5, -0.10, 0.10],
    };
}

/**
 * Return true if `val` lies within coplanar epsilon of any tracked plane.
 * @param {number} val
 * @param {number[]} list
 * @returns {boolean}
 */
function _hasNearPlane(val, list) {
    for (const p of list) {
        if (Math.abs(val - p) < 0.0003) return true;
    }
    return false;
}

/**
 * Shift a box center along one axis until both faces clear tracked planes.
 * @param {number} center
 * @param {number} half
 * @param {number[]} list
 * @param {number} step
 * @returns {number}
 */
function _nudgeAxis(center, half, list, step) {
    let c = center;
    for (let tries = 0; tries < 64; tries++) {
        if (!_hasNearPlane(c - half, list) && !_hasNearPlane(c + half, list)) {
            return c;
        }
        c += step;
    }
    return c;
}

/**
 * Record axis-aligned face planes for a placed box spec.
 * @param {PlaneTracker} planes
 * @param {VoxelBoxSpec} spec
 */
function _registerPlanes(planes, spec) {
    const [w, h, d, x, y, z, rot] = spec;
    const rx = rot?.[0] ?? 0;
    const ry = rot?.[1] ?? 0;
    const rz = rot?.[2] ?? 0;
    if (ry === 0 && rz === 0) planes.x.push(x - w * 0.5, x + w * 0.5);
    if (rx === 0 && rz === 0) planes.y.push(y - h * 0.5, y + h * 0.5);
    if (rx === 0 && ry === 0) planes.z.push(z - d * 0.5, z + d * 0.5);
}

/**
 * Resolve an axis-aligned box spec against tracked planes so zero faces coplanar-match.
 * @param {VoxelBoxSpec} spec
 * @param {PlaneTracker} planes
 * @param {NudgeDir} dir
 * @returns {VoxelBoxSpec}
 */
function _resolveNonCoplanar(spec, planes, dir) {
    const [w, h, d, x, y, z, rot] = spec;
    const stepX = dir.dx >= 0 ? 0.00041 : -0.00041;
    const stepY = dir.dy >= 0 ? 0.00037 : -0.00037;
    const stepZ = dir.dz >= 0 ? 0.00043 : -0.00043;
    const nx = _nudgeAxis(x, w * 0.5, planes.x, stepX);
    const ny = _nudgeAxis(y, h * 0.5, planes.y, stepY);
    const nz = _nudgeAxis(z, d * 0.5, planes.z, stepZ);
    return [w, h, d, nx, ny, nz, rot];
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
 * Place a batch of same-color voxel boxes using `ctx.boxes` and track their planes.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {string} color
 * @param {VoxelBoxSpec[]} specs
 */
function _addBoxes(group, opts, color, specs) {
    for (const spec of specs) {
        _registerPlanes(opts.planes, spec);
    }
    opts.ctx.boxes(group, color, _shiftSpecs(specs, opts.dy));
}

/**
 * Place a single voxel box with optional rotation and shadow flag, tracking planes.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {string} color
 * @param {VoxelBoxSpec} spec
 * @param {boolean} [castShadow=true]
 */
function _addSpec(group, opts, color, spec, castShadow = true) {
    const [w, h, d, x, y, z, rot] = spec;
    _registerPlanes(opts.planes, spec);
    const mesh = opts.ctx.box(w, h, d, color, x, y + opts.dy, z);
    if (mesh && !castShadow) {
        mesh.castShadow = false;
    }
    group.add(rot ? opts.ctx.rotBox(mesh, rot) : mesh);
}

/**
 * Place multiple voxel boxes with explicit shadow toggle.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {string} color
 * @param {VoxelBoxSpec[]} specs
 * @param {boolean} [castShadow=true]
 */
function _addSpecList(group, opts, color, specs, castShadow = true) {
    for (const spec of specs) {
        _addSpec(group, opts, color, spec, castShadow);
    }
}

// ─── Crown domes (minimum vs medium/high) ────────────────────────────────────

/**
 * Classic low-poly Minecraft-style crown cap, back band, and temple/sideburn blocks.
 * Clears head faces and ears (`x: ±0.53, y: 2.52..2.72, z: -0.10..0.10`) with zero coplanar seams.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMinimumCrownDome(group, opts) {
    const { palette } = opts;
    _addBoxes(group, opts, palette.topCol, [
        [1.06, 0.20, 1.06, 0, 3.24, 0],
    ]);
    /** @type {VoxelBoxSpec[]} */
    const midSpecs = [
        [1.04, 0.28, 0.14, 0, 2.98, -0.52],
    ];
    /** @type {VoxelBoxSpec[]} */
    const napeSpecs = [
        [0.84, 0.24, 0.12, 0, 2.71, -0.515],
    ];
    for (const s of [-1, 1]) {
        midSpecs.push(
            [0.13, 0.32, 0.81, s * 0.525, 2.96, -0.025],
            [0.11, 0.24, 0.22, s * 0.512, 2.66,  0.28]
        );
    }
    _addBoxes(group, opts, palette.midCol, midSpecs);
    _addBoxes(group, opts, palette.napeCol, napeSpecs);
}

/**
 * Build lower 5x5 dome skirt (`midCol`) and inner crown base (`topCol`).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addDomeBase(group, opts) {
    const { palette, rnd } = opts;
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
    _addBoxes(group, opts, palette.midCol, midSpecs);
    _addBoxes(group, opts, palette.topCol, topSpecs);
}

/**
 * Build stepped upper 3x3 dome and rounded top crest (`topCol`).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addDomeCrest(group, opts) {
    const { palette, rnd } = opts;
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
    _addBoxes(group, opts, palette.topCol, specs);
}

/**
 * Build temple wraps, crisp sideburns, back band, and tapered nape wrap.
 * Clears ears (`x: ±0.53, y: 2.52..2.72, z: -0.10..0.10`) with zero coplanar faces.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addSideAndNape(group, opts) {
    const { palette } = opts;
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
    _addBoxes(group, opts, palette.midCol, midSpecs);
    _addBoxes(group, opts, palette.napeCol, napeSpecs);
}

/**
 * Shared rounded multi-step crown dome, sideburns, and nape wrap.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addCrownDome(group, opts) {
    _addDomeBase(group, opts);
    _addDomeCrest(group, opts);
    _addSideAndNape(group, opts);
}

// ─── Style silhouettes ───────────────────────────────────────────────────────

/**
 * Short hair: streamlined fringe at `minimum`; sculpted crown tufts & bangs at `medium`/`high`.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addShortHair(group, opts) {
    const { palette, rnd, tier } = opts;
    if (tier === 'minimum') {
        _addSpecList(group, opts, palette.midCol, [
            [0.38, 0.11, 0.11, -0.24, 3.04, 0.488],
            [0.40, 0.11, 0.12,  0.22, 3.05, 0.496],
        ], false);
        _addBoxes(group, opts, palette.napeCol, [
            [0.32, 0.12, 0.11, 0, 2.49, -0.52],
        ]);
        return;
    }

    const jx = (rnd() - 0.5) * 0.02;
    const jz = (rnd() - 0.5) * 0.02;
    const dh = rnd() * 0.014;
    _addSpecList(group, opts, palette.topCol, [
        [0.24, 0.08, 0.28, -0.14 + jx, 3.43, 0.14 + jz, [0.06,  0.12,  0.08]],
        [0.22, 0.08, 0.26,  0.08 - jx, 3.42, 0.06 - jz, [0.04, -0.10, -0.06]],
    ]);
    /** @type {VoxelBoxSpec[]} */
    const bangs = [
        [0.24, 0.16 + dh, 0.14, -0.34, 3.01 + dh * 0.5, 0.49],
        [0.22, 0.14 + dh, 0.13, -0.14, 3.04 + dh * 0.5, 0.50],
        [0.18, 0.11 + dh, 0.12,  0.08, 3.07 + dh * 0.5, 0.49],
        [0.26, 0.15 + dh, 0.13,  0.31, 3.02 + dh * 0.5, 0.48],
    ];
    for (const bang of bangs) {
        const safe = _resolveNonCoplanar(bang, opts.planes, { dx: 0.0021, dy: 0.0021, dz: 0.0021 });
        _addSpec(group, opts, palette.midCol, safe, true);
    }
    _addSpec(group, opts, palette.midCol, [0.18, 0.11, 0.10, -0.25 + jx * 0.5, 2.985, 0.51, [0.06, 0.08, -0.18]]);
    _addBoxes(group, opts, palette.napeCol, [
        [0.32, 0.14, 0.12, 0, 2.45, -0.52],
    ]);
}

/**
 * Scatter rotated curl cubes around a list of anchor coordinates.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {string} color
 * @param {[number, number, number][]} anchors
 * @param {{ min:number, span:number, sx?:number, sy?:number, sz?:number, rotAmt:number }} cfg
 */
function _scatterCurls(group, opts, color, anchors, cfg) {
    const { rnd } = opts;
    const { min, span, sx = 1, sy = 1, sz = 1, rotAmt } = cfg;
    for (const [ax, ay, az] of anchors) {
        const base = min + rnd() * span;
        const rot = /** @type {VoxelRot} */ ([
            (rnd() - 0.5) * rotAmt,
            (rnd() - 0.5) * rotAmt * 1.2,
            (rnd() - 0.5) * rotAmt,
        ]);
        _addSpec(group, opts, color, [
            base * sx,
            base * sy,
            base * sz,
            ax + (rnd() - 0.5) * 0.03,
            ay + (rnd() - 0.5) * 0.03,
            az + (rnd() - 0.5) * 0.03,
            rot,
        ]);
    }
}

/**
 * Streamlined low-poly blocky curly/wavy silhouette for `minimum` tier.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {boolean} wavy
 */
function _addMinimumCurlyHair(group, opts, wavy) {
    const { palette } = opts;
    _addBoxes(group, opts, palette.topCol, [
        [0.42, 0.14, 0.42, -0.22, 3.36,  0.08],
        [0.42, 0.14, 0.42,  0.23, 3.38, -0.09],
    ]);
    _addSpecList(group, opts, palette.midCol, [
        [0.34, 0.13, 0.12, -0.23, 3.05, 0.495],
        [0.34, 0.13, 0.12,  0.22, 3.06, 0.505],
    ], false);
    /** @type {VoxelBoxSpec[]} */
    const sideSpecs = [
        [0.14, 0.27, 0.34, -0.54, 2.97,  0.04],
        [0.14, 0.27, 0.34,  0.54, 2.96, -0.04],
    ];
    /** @type {VoxelBoxSpec[]} */
    const napeSpecs = [
        [0.64, 0.24, 0.14, 0, 2.75, -0.55],
    ];
    if (wavy) {
        napeSpecs.push([0.58, 0.24, 0.14, 0, 2.50, -0.56]);
    }
    _addBoxes(group, opts, palette.midCol, sideSpecs);
    _addBoxes(group, opts, palette.napeCol, napeSpecs);
}

/**
 * Curly / wavy hair: dense clusters of rotated curl cubes (0.16-0.22).
 * Front curl anchors sit at `y >= 3.05` so rotated cubes never dip below `2.90`.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {boolean} wavy
 */
function _addCurlyHair(group, opts, wavy) {
    if (opts.tier === 'minimum') {
        _addMinimumCurlyHair(group, opts, wavy);
        return;
    }
    const { palette } = opts;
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
        [-0.36, 3.07,  0.49], [-0.18, 3.09,  0.51], [0.00, 3.10, 0.52], [0.18, 3.09, 0.51], [0.36, 3.07, 0.49],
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
    _scatterCurls(group, opts, palette.topCol, crownAnchors, { min: 0.17, span: 0.05, sx, sy, rotAmt });
    _scatterCurls(group, opts, palette.midCol, midAnchors, { min: 0.16, span: 0.05, sx, sy, rotAmt });
    _scatterCurls(group, opts, palette.napeCol, napeAnchors, { min: 0.16, span: 0.04, sx, sy, rotAmt });
}

/**
 * Render one horizontal tier of the long back hair cascade.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {{ y:number, h:number, z:number, rx:number, taper:number, w:number, d:number }} tierCfg
 */
function _addLongBackTier(group, opts, tierCfg) {
    const { palette, rnd } = opts;
    const { y, h, z, rx, taper, w, d } = tierCfg;
    for (let i = 0; i < 5; i++) {
        const x = -0.36 + i * 0.18;
        const centerDrop = (2 - Math.abs(i - 2)) * taper;
        const strandH = h + centerDrop + Math.floor(rnd() * 4) * 0.008;
        const strandY = y - centerDrop * 0.45 + (i % 2) * 0.008;
        const rz = (i - 2) * 0.025;
        const zMid = z - (i % 2) * 0.014;
        const zNape = z + 0.055 - (i % 2) * 0.012;
        _addSpec(group, opts, palette.midCol, [w, strandH, d, x, strandY, zMid, [rx, 0, rz]]);
        _addSpec(group, opts, palette.napeCol, [w - 0.024, strandH * 0.84, d * 0.72, x, strandY - 0.012, zNape, [rx, 0, rz]]);
    }
}

/**
 * Streamlined long/flowing silhouette for `minimum` tier.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {boolean} flowing
 */
function _addMinimumLongHair(group, opts, flowing) {
    const { palette } = opts;
    const backW = flowing ? 0.94 : 0.86;
    _addSpecList(group, opts, palette.midCol, [
        [0.34, 0.12, 0.12, -0.25, 3.045, 0.492],
        [0.34, 0.12, 0.12,  0.25, 3.045, 0.498],
    ], false);
    /** @type {VoxelBoxSpec[]} */
    const midSpecs = [
        [backW, 0.76, 0.15, 0, 2.48, -0.58],
    ];
    /** @type {VoxelBoxSpec[]} */
    const napeSpecs = [
        [backW - 0.06, 0.66, 0.14, 0, 1.82, -0.64],
    ];
    for (const s of [-1, 1]) {
        midSpecs.push(
            [0.14, 0.72, 0.16, s * 0.54, 2.52, 0.26],
            [0.13, 0.34, 0.13, s * 0.44, 2.04, 0.42]
        );
    }
    _addBoxes(group, opts, palette.midCol, midSpecs);
    _addBoxes(group, opts, palette.napeCol, napeSpecs);
}

/**
 * Long / flowing hair: parted swept bangs, shoulder-framing front locks, 3-tier flaring back cascade.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {boolean} flowing
 */
function _addLongHair(group, opts, flowing) {
    if (opts.tier === 'minimum') {
        _addMinimumLongHair(group, opts, flowing);
        return;
    }
    const { palette } = opts;
    const rxBoost = flowing ? 0.03 : 0;
    const taper = flowing ? 0.07 : 0.045;
    _addSpecList(group, opts, palette.midCol, [
        [0.24, 0.14, 0.13, -0.28, 3.03,  0.49, [0.06,  0.10,  0.18]],
        [0.24, 0.14, 0.13,  0.28, 3.03,  0.49, [0.06, -0.10, -0.18]],
        [0.14, 0.13, 0.11, -0.40, 2.985, 0.47, [0.04,  0.14,  0.10]],
        [0.14, 0.13, 0.11,  0.40, 2.985, 0.47, [0.04, -0.14, -0.10]],
    ]);
    for (const s of [-1, 1]) {
        const sideFlare = flowing ? -s * 0.06 : -s * 0.025;
        _addSpec(group, opts, palette.midCol,  [0.15,  0.46, 0.18, s * 0.54,  2.68, 0.22, [0.04, 0, sideFlare]]);
        _addSpec(group, opts, palette.midCol,  [0.145, 0.32, 0.17, s * 0.54,  2.31, 0.29, [0.06, 0, sideFlare]]);
        _addSpec(group, opts, palette.midCol,  [0.13,  0.22, 0.13, s * 0.44,  2.02, 0.42, [0.05, 0, sideFlare]]);
        _addSpec(group, opts, palette.napeCol, [0.12,  0.34, 0.14, s * 0.515, 2.32, 0.04, [0.03, 0, 0]]);
    }
    _addLongBackTier(group, opts, { y: 2.68, h: 0.50, z: -0.59, rx: 0.07 + rxBoost, taper: 0.02,  w: 0.216, d: 0.142 });
    _addLongBackTier(group, opts, { y: 2.15, h: 0.56, z: -0.65, rx: 0.10 + rxBoost, taper: 0.03,  w: 0.210, d: 0.138 });
    _addLongBackTier(group, opts, { y: 1.65, h: 0.46, z: -0.73, rx: 0.13 + rxBoost, taper,         w: 0.202, d: 0.134 });
}

/**
 * Streamlined spiky silhouette for `minimum` tier.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMinimumSpikyHair(group, opts) {
    const { palette } = opts;
    _addSpecList(group, opts, palette.topCol, [
        [0.20, 0.38, 0.20, 0, 3.51, -0.02, [-0.14, 0.08, 0.04]],
    ]);
    _addSpecList(group, opts, palette.midCol, [
        [0.16, 0.28, 0.16, -0.53, 3.12,  0.08, [ 0.06, 0,  0.54]],
        [0.16, 0.28, 0.16,  0.53, 3.12,  0.08, [ 0.06, 0, -0.54]],
    ]);
    _addSpecList(group, opts, palette.midCol, [
        [0.26, 0.13, 0.12, -0.22, 3.06, 0.495],
        [0.26, 0.13, 0.12,  0.22, 3.06, 0.502],
    ], false);
    _addSpec(group, opts, palette.napeCol, [0.18, 0.26, 0.16, 0, 2.74, -0.55, [-0.52, 0, 0]]);
}

/**
 * Spiky hair: crown dome with angled wedge spikes radiating upward and outward.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addSpikyHair(group, opts) {
    if (opts.tier === 'minimum') {
        _addMinimumSpikyHair(group, opts);
        return;
    }
    const { palette, rnd } = opts;
    const jx = (rnd() - 0.5) * 0.025;
    const jz = (rnd() - 0.5) * 0.025;
    const jrot = (rnd() - 0.5) * 0.06;
    _addSpecList(group, opts, palette.topCol, [
        [0.18, 0.44, 0.20,  0.00 + jx, 3.53, -0.02 + jz, [-0.14 + jrot,  0.12,  0.04]],
        [0.16, 0.36, 0.18, -0.22 + jx, 3.46,  0.16 - jz, [ 0.24, -0.15,  0.34 + jrot]],
        [0.16, 0.36, 0.18,  0.22 - jx, 3.46,  0.16 + jz, [ 0.24,  0.15, -0.34 - jrot]],
        [0.17, 0.38, 0.18, -0.24,      3.44, -0.24,      [-0.32,  0.18,  0.30]],
        [0.17, 0.38, 0.18,  0.24,      3.44, -0.24,      [-0.32, -0.18, -0.30]],
        [0.18, 0.35, 0.18,  0.00,      3.42, -0.36,      [-0.46,  0.00,  0.00]],
    ]);
    _addSpecList(group, opts, palette.midCol, [
        [0.15, 0.32, 0.16, -0.53, 3.12,  0.10, [ 0.06,  0.00,  0.58]],
        [0.15, 0.32, 0.16,  0.53, 3.12,  0.10, [ 0.06,  0.00, -0.58]],
        [0.14, 0.28, 0.16, -0.52, 3.04, -0.30, [-0.36,  0.00,  0.46]],
        [0.14, 0.28, 0.16,  0.52, 3.04, -0.30, [-0.36,  0.00, -0.46]],
        [0.14, 0.20, 0.12, -0.28, 3.04,  0.50, [ 0.20,  0.10,  0.22]],
        [0.14, 0.19, 0.12,  0.04, 3.06,  0.51, [ 0.24, -0.08, -0.12]],
        [0.13, 0.19, 0.12,  0.30, 3.03,  0.49, [ 0.18, -0.12, -0.24]],
    ]);
    _addSpecList(group, opts, palette.napeCol, [
        [0.14, 0.26, 0.15, -0.26, 2.76, -0.54, [-0.52, 0.00,  0.24]],
        [0.15, 0.28, 0.15,  0.00, 2.72, -0.55, [-0.56, 0.00,  0.00]],
        [0.14, 0.26, 0.15,  0.26, 2.76, -0.54, [-0.52, 0.00, -0.24]],
    ]);
}

/**
 * Streamlined ponytail silhouette for `minimum` tier.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMinimumPonytailHair(group, opts) {
    const { palette } = opts;
    _addSpecList(group, opts, palette.midCol, [
        [0.24, 0.12, 0.12, -0.24, 3.05, 0.492],
        [0.24, 0.12, 0.12,  0.24, 3.05, 0.498],
    ], false);
    _addBoxes(group, opts, palette.accent, [
        [0.28, 0.12, 0.15, 0, 2.75, -0.545],
    ]);
    _addSpec(group, opts, palette.midCol, [0.24, 0.86, 0.18, 0, 2.26, -0.66, [0.18, 0, 0]]);
}

/**
 * Ponytail: pulled-back bangs, accent hair-tie at (0, 2.75, -0.545), 3-segment tail.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addPonytailHair(group, opts) {
    if (opts.tier === 'minimum') {
        _addMinimumPonytailHair(group, opts);
        return;
    }
    const { palette, rnd } = opts;
    const sway = (rnd() - 0.5) * 0.025;
    _addSpecList(group, opts, palette.midCol, [
        [0.22, 0.13, 0.12, -0.26, 3.04, 0.49, [0.05,  0.10,  0.16]],
        [0.22, 0.13, 0.12,  0.26, 3.04, 0.49, [0.05, -0.10, -0.16]],
    ]);
    _addBoxes(group, opts, palette.midCol, [
        [0.20, 0.18, 0.12, 0, 2.80, -0.52],
    ]);
    _addBoxes(group, opts, palette.accent, [
        [0.28, 0.12, 0.15, 0, 2.75, -0.545],
    ]);
    _addSpecList(group, opts, palette.midCol, [
        [0.24, 0.44, 0.18, sway * 0.5, 2.52, -0.635, [0.18, 0, sway * 1.4]],
        [0.22, 0.46, 0.18, sway,       2.12, -0.71,  [0.22, 0, sway * 2.0]],
    ]);
    _addSpec(group, opts, palette.napeCol, [0.16, 0.36, 0.14, sway * 1.3, 1.74, -0.79, [0.26, 0, sway * 2.2]]);
}

/**
 * Streamlined bun silhouette for `minimum` tier.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMinimumBunHair(group, opts) {
    const { palette } = opts;
    _addSpecList(group, opts, palette.midCol, [
        [0.18, 0.12, 0.10, -0.28, 3.04, 0.492],
        [0.18, 0.12, 0.10,  0.28, 3.04, 0.498],
    ], false);
    _addBoxes(group, opts, palette.midCol, [
        [0.42, 0.34, 0.34, 0, 3.30, -0.52],
    ]);
    _addSpec(group, opts, palette.accent, [0.45, 0.08, 0.24, 0, 3.174, -0.46, [-0.35, 0, 0]]);
}

/**
 * Bun: soft front wisps plus sculpted 2-tier upper-back bun with accent tie band.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addBunHair(group, opts) {
    if (opts.tier === 'minimum') {
        _addMinimumBunHair(group, opts);
        return;
    }
    const { palette, rnd } = opts;
    const jx = (rnd() - 0.5) * 0.02;
    const jy = (rnd() - 0.5) * 0.015;
    _addSpecList(group, opts, palette.midCol, [
        [0.15, 0.14, 0.10, -0.32, 3.02,  0.49, [0.06,  0.12,  0.22]],
        [0.15, 0.14, 0.10,  0.32, 3.02,  0.49, [0.06, -0.12, -0.22]],
        [0.10, 0.14, 0.10, -0.43, 2.985, 0.47, [0.04,  0.14,  0.12]],
        [0.10, 0.14, 0.10,  0.43, 2.985, 0.47, [0.04, -0.14, -0.12]],
    ]);
    _addBoxes(group, opts, palette.midCol, [
        [0.42, 0.34, 0.34, jx * 0.5, 3.30 + jy * 0.5, -0.52],
    ]);
    _addBoxes(group, opts, palette.topCol, [
        [0.30, 0.24, 0.24, jx, 3.45 + jy, -0.53],
    ]);
    _addBoxes(group, opts, palette.napeCol, [
        [0.32, 0.14, 0.22, 0, 3.14, -0.55],
    ]);
    _addSpec(group, opts, palette.accent, [0.45, 0.08, 0.24, 0, 3.174, -0.46, [-0.35, 0, 0]]);
}

/**
 * Streamlined braids silhouette for `minimum` tier (chest clearance `z >= 0.49`).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMinimumBraidsHair(group, opts) {
    const { palette } = opts;
    _addSpecList(group, opts, palette.midCol, [
        [0.26, 0.12, 0.12, -0.26, 3.05, 0.492],
        [0.26, 0.12, 0.12,  0.26, 3.05, 0.498],
    ], false);
    /** @type {VoxelBoxSpec[]} */
    const sideBraids = [];
    /** @type {VoxelBoxSpec[]} */
    const ties = [];
    for (const s of [-1, 1]) {
        sideBraids.push(
            [0.135, 0.38, 0.15, s * 0.518, 2.66, 0.30, [0.14, 0, 0]],
            [0.14,  0.62, 0.14, s * 0.40,  2.02, 0.58, [0.05, 0, 0]]
        );
        ties.push([0.136, 0.07, 0.136, s * 0.38, 1.67, 0.58]);
    }
    _addSpecList(group, opts, palette.midCol, sideBraids);
    _addBoxes(group, opts, palette.accent, ties);
}

/**
 * Braids: parted bangs plus twin stepped braided tails routed forward onto the chest.
 * Clears head, ears, arms (`slim..stocky`), and `stocky` torso front (`z = +0.341`).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addBraidsHair(group, opts) {
    if (opts.tier === 'minimum') {
        _addMinimumBraidsHair(group, opts);
        return;
    }
    const { palette, rnd } = opts;
    const jrot = (rnd() - 0.5) * 0.04;
    _addSpecList(group, opts, palette.midCol, [
        [0.24, 0.14, 0.13, -0.28, 3.04, 0.49, [0.05,  0.10,  0.14]],
        [0.24, 0.14, 0.13,  0.28, 3.04, 0.49, [0.05, -0.10, -0.14]],
    ]);
    /** @type {VoxelBoxSpec[]} */
    const midLinks = [];
    /** @type {VoxelBoxSpec[]} */
    const napeLinks = [];
    /** @type {VoxelBoxSpec[]} */
    const ties = [];
    for (const s of [-1, 1]) {
        midLinks.push(
            [0.14, 0.24, 0.14, s * 0.52,  2.76, 0.20,  [0.06,  0,                -s * 0.06]],
            [0.13, 0.22, 0.13, s * 0.515, 2.35, 0.47,  [0.12, -s * 0.15,         s * 0.10]],
            [0.13, 0.14, 0.12, s * 0.43,  2.07, 0.525, [0.08, -s * (0.12 + jrot), s * 0.14]],
            [0.12, 0.18, 0.12, s * 0.37,  1.83, 0.53,  [0.04, -s * 0.08,         0]]
        );
        napeLinks.push(
            [0.13, 0.20, 0.14, s * 0.515, 2.56, 0.34, [0.16, -s * 0.18, -s * 0.08]],
            [0.13, 0.18, 0.13, s * 0.50,  2.18, 0.49, [0.08, -s * 0.10,  s * 0.08]],
            [0.12, 0.18, 0.12, s * 0.39,  1.96, 0.53, [0.06,  s * (0.10 - jrot), s * 0.06]],
            [0.09, 0.15, 0.09, s * 0.37,  1.61, 0.53, [0.04,  0,          0]]
        );
        ties.push([0.136, 0.07, 0.136, s * 0.37, 1.72, 0.53]);
    }
    _addSpecList(group, opts, palette.midCol, midLinks);
    _addSpecList(group, opts, palette.napeCol, napeLinks);
    _addBoxes(group, opts, palette.accent, ties);
}

/**
 * Add dark inner hood rim (`napeCol`) and peeking hair fringe tufts underneath.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {boolean} castShadow
 */
function _addHoodFringe(group, opts, castShadow) {
    const { palette } = opts;
    _addSpec(group, opts, palette.napeCol, [0.94, 0.10, 0.12, 0, 3.09, 0.48], castShadow);
    _addBoxes(group, opts, palette.napeCol, [
        [0.10, 0.78, 0.14, -0.515, 2.66, 0.37],
        [0.10, 0.78, 0.14,  0.515, 2.66, 0.37],
    ]);
    if (!castShadow) {
        _addSpecList(group, opts, palette.midCol, [
            [0.24, 0.11, 0.10, -0.24, 3.01, 0.495],
            [0.22, 0.11, 0.10,  0.22, 3.01, 0.502],
        ], false);
        return;
    }
    _addSpecList(group, opts, palette.midCol, [
        [0.22, 0.13, 0.10, -0.26, 2.99,  0.50, [0.08,  0.06, -0.14]],
        [0.18, 0.12, 0.10,  0.22, 3.00,  0.50, [0.08, -0.06,  0.12]],
        [0.09, 0.14, 0.08, -0.43, 2.985, 0.48, [0.04,  0.10,  0.10]],
        [0.09, 0.14, 0.08,  0.43, 2.985, 0.48, [0.04, -0.10, -0.10]],
    ]);
    _addSpec(group, opts, palette.topCol, [0.18, 0.11, 0.10, -0.04, 3.02, 0.51, [0.10, 0, -0.08]]);
}

/**
 * Add high-tier micro-voxel cloth pleats and peeking hairline tufts to `hooded`.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {{ hoodCol: string, hoodLight: string, hoodDark: string }} hoodCols
 */
function _addHoodedHighRelief(group, opts, hoodCols) {
    const { palette, rnd, planes } = opts;
    /** @type {Array<{ pos: [number, number, number], col: string, dir: NudgeDir }>} */
    const cowlSlots = [
        { pos: [-0.36, 3.36,  0.26], col: hoodCols.hoodLight, dir: { dx: -0.0023, dy: 0.0023, dz:  0.0023 } },
        { pos: [ 0.34, 3.37,  0.22], col: hoodCols.hoodLight, dir: { dx:  0.0023, dy: 0.0023, dz:  0.0023 } },
        { pos: [-0.28, 3.39, -0.28], col: hoodCols.hoodLight, dir: { dx: -0.0023, dy: 0.0023, dz: -0.0023 } },
        { pos: [ 0.26, 3.38, -0.32], col: hoodCols.hoodLight, dir: { dx:  0.0023, dy: 0.0023, dz: -0.0023 } },
        { pos: [-0.14, 3.24,  0.55], col: hoodCols.hoodLight, dir: { dx: -0.0023, dy: 0.0023, dz:  0.0023 } },
        { pos: [ 0.16, 3.23,  0.54], col: hoodCols.hoodLight, dir: { dx:  0.0023, dy: 0.0023, dz:  0.0023 } },
        { pos: [-0.61, 3.06,  0.20], col: hoodCols.hoodCol,   dir: { dx: -0.0023, dy: 0.0023, dz:  0.0023 } },
        { pos: [ 0.61, 3.04,  0.18], col: hoodCols.hoodCol,   dir: { dx:  0.0023, dy: 0.0023, dz:  0.0023 } },
        { pos: [-0.62, 2.66, -0.18], col: hoodCols.hoodCol,   dir: { dx: -0.0023, dy: 0.0023, dz: -0.0023 } },
        { pos: [ 0.62, 2.64, -0.16], col: hoodCols.hoodCol,   dir: { dx:  0.0023, dy: 0.0023, dz: -0.0023 } },
        { pos: [-0.30, 3.16, -0.62], col: hoodCols.hoodDark,  dir: { dx: -0.0023, dy: 0.0023, dz: -0.0023 } },
        { pos: [ 0.28, 3.14, -0.63], col: hoodCols.hoodDark,  dir: { dx:  0.0023, dy: 0.0023, dz: -0.0023 } },
        { pos: [ 0.02, 2.86, -0.62], col: hoodCols.hoodDark,  dir: { dx:  0.0023, dy: 0.0023, dz: -0.0023 } },
        { pos: [-0.15, 3.08,  0.52], col: palette.topCol,    dir: { dx: -0.0023, dy: 0.0023, dz:  0.0023 } },
        { pos: [ 0.14, 3.09,  0.52], col: palette.midCol,    dir: { dx:  0.0023, dy: 0.0023, dz:  0.0023 } },
    ];
    for (let i = 0; i < cowlSlots.length; i++) {
        const slot = cowlSlots[i];
        const sz = 0.084 + rnd() * 0.036;
        const h = 0.080 + rnd() * 0.034;
        const d = 0.084 + rnd() * 0.036;
        const x = slot.pos[0] + (rnd() - 0.5) * 0.024 + i * 0.0005;
        const y = Math.max(slot.pos[1] + (rnd() - 0.5) * 0.018, 2.55);
        const z = slot.pos[2] + (rnd() - 0.5) * 0.022 + i * 0.0004;
        const safe = _resolveNonCoplanar([sz, h, d, x, y, z], planes, slot.dir);
        _addSpec(group, opts, slot.col, safe);
    }
}

/**
 * Hooded: layered cloth cowl, dark inner rim (`napeCol`), angled brow peak, peeking fringe.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {VoxelHairColors|undefined} colors
 */
function _addHoodedHair(group, opts, colors) {
    const { ctx, tier } = opts;
    const hoodCol = colors?.accent || ctx.darken(colors?.shirt || '#2a3a5a', 0.12);
    const hoodLight = ctx.lighten(hoodCol, 0.07);
    const hoodDark = ctx.darken(hoodCol, 0.12);

    _addBoxes(group, opts, hoodCol, [
        [1.16, 0.20, 1.12,  0,    3.23, -0.03],
        [0.18, 1.04, 0.88, -0.56, 2.65, -0.08],
        [0.18, 1.04, 0.88,  0.56, 2.65, -0.08],
    ]);
    _addBoxes(group, opts, hoodDark, [
        [0.96, 1.06, 0.16, 0, 2.65, -0.55],
        [1.14, 0.08, 0.86, 0, 2.14, -0.06],
    ]);
    if (tier === 'minimum') {
        _addHoodFringe(group, opts, false);
        return;
    }

    _addBoxes(group, opts, hoodLight, [[0.96, 0.12, 0.94, 0, 3.35, -0.06]]);
    _addSpecList(group, opts, hoodCol, [
        [0.34, 0.13, 0.18, -0.32, 3.14, 0.50, [0.16,  0.08,  0.14]],
        [0.34, 0.13, 0.18,  0.32, 3.14, 0.50, [0.16, -0.08, -0.14]],
    ]);
    _addSpec(group, opts, hoodLight, [0.42, 0.14, 0.22, 0, 3.16, 0.54, [0.22, 0, 0]]);
    _addSpec(group, opts, hoodDark, [0.66, 0.22, 0.26, 0, 3.22, -0.60, [-0.28, 0, 0]]);
    _addHoodFringe(group, opts, true);
    if (tier === 'high') {
        _addHoodedHighRelief(group, opts, { hoodCol, hoodLight, hoodDark });
    }
}

// ─── High-tier micro-voxel hair relief ───────────────────────────────────────

/**
 * Determine outward/upward plane-nudge direction for a micro-voxel relief zone.
 * @param {ReliefSlot} slot
 * @returns {NudgeDir}
 */
function _getReliefNudgeDir(slot) {
    const [ax, , az] = slot.pos;
    const dx = ax >= 0 ? 0.0023 : -0.0023;
    const dz = az >= 0 ? 0.0023 : -0.0023;
    return { dx, dy: 0.0023, dz };
}

/**
 * Pick 3-tone or bright highlight color for a micro-voxel relief slot.
 * @param {ReliefSlot['zone']} zone
 * @param {HairPalette} palette
 * @param {() => number} rnd
 * @param {string} hiCol
 * @returns {string}
 */
function _pickZoneColor(zone, palette, rnd, hiCol) {
    const roll = rnd();
    if (zone === 'crown') {
        return roll < 0.36 ? hiCol : palette.topCol;
    }
    if (zone === 'front') {
        return roll < 0.48 ? palette.topCol : palette.midCol;
    }
    if (zone === 'temple') {
        return roll < 0.35 ? palette.topCol : palette.midCol;
    }
    return roll < 0.45 ? palette.midCol : palette.napeCol;
}

/**
 * Return rear/style-tailored relief slots so locks on `bun`/`ponytail`/`braids`/`long` stay aligned.
 * @param {string} style
 * @returns {ReliefSlot[]}
 */
function _getRearAndStyleSlots(style) {
    /** @type {ReliefSlot[]} */
    const rear = [
        { pos: [-0.32, 3.14, -0.54], zone: 'rear' },
        { pos: [ 0.33, 3.13, -0.54], zone: 'rear' },
        { pos: [-0.22, 2.86, -0.56], zone: 'rear' },
        { pos: [ 0.20, 2.84, -0.56], zone: 'rear' },
    ];
    if (style === 'bun') {
        rear.push(
            { pos: [ 0.03, 3.38, -0.68], zone: 'style' },
            { pos: [-0.14, 3.31, -0.65], zone: 'style' },
            { pos: [ 0.15, 3.32, -0.64], zone: 'style' }
        );
        return rear;
    }
    rear.push({ pos: [0.02, 3.18, -0.56], zone: 'rear' });
    if (style === 'ponytail') {
        rear.push(
            { pos: [-0.07, 2.48, -0.69], zone: 'style' },
            { pos: [ 0.08, 2.18, -0.76], zone: 'style' }
        );
    } else if (style === 'long' || style === 'flowing') {
        rear.push(
            { pos: [-0.26, 2.42, -0.66], zone: 'style' },
            { pos: [ 0.26, 2.02, -0.73], zone: 'style' }
        );
    } else if (style === 'braids') {
        rear.push(
            { pos: [-0.41, 2.04, 0.58], zone: 'style' },
            { pos: [ 0.41, 2.04, 0.58], zone: 'style' }
        );
    }
    return rear;
}

/**
 * High-tier tactile micro-voxel relief pass (`18-26` cubes of `0.08..0.13` sizes)
 * across top crown, front curl ridge (`y >= 3.06`), temples, and rear locks.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {string} style
 */
function _addHighMicroVoxelRelief(group, opts, style) {
    const { palette, rnd, ctx, planes } = opts;
    const hiCol = ctx.lighten(palette.base, 0.14);
    /** @type {ReliefSlot[]} */
    const slots = [
        // Top crown
        { pos: [-0.28, 3.38,  0.24], zone: 'crown' },
        { pos: [-0.08, 3.45,  0.22], zone: 'crown' },
        { pos: [ 0.14, 3.44,  0.20], zone: 'crown' },
        { pos: [ 0.30, 3.37,  0.18], zone: 'crown' },
        { pos: [-0.24, 3.41, -0.06], zone: 'crown' },
        { pos: [ 0.04, 3.47, -0.04], zone: 'crown' },
        { pos: [ 0.27, 3.40, -0.09], zone: 'crown' },
        { pos: [-0.12, 3.42, -0.28], zone: 'crown' },
        { pos: [ 0.16, 3.41, -0.26], zone: 'crown' },
        // Front curl ridge (strictly minY >= 3.06, well above eyes/brows y <= 2.95)
        { pos: [-0.36, 3.15, 0.51], zone: 'front' },
        { pos: [-0.20, 3.19, 0.53], zone: 'front' },
        { pos: [-0.04, 3.21, 0.54], zone: 'front' },
        { pos: [ 0.13, 3.20, 0.53], zone: 'front' },
        { pos: [ 0.28, 3.17, 0.52], zone: 'front' },
        { pos: [ 0.39, 3.14, 0.49], zone: 'front' },
        // Temples (clearing ears y <= 2.72)
        { pos: [-0.55, 3.12,  0.22], zone: 'temple' },
        { pos: [-0.57, 3.02,  0.04], zone: 'temple' },
        { pos: [-0.55, 2.89, -0.18], zone: 'temple' },
        { pos: [ 0.55, 3.12,  0.22], zone: 'temple' },
        { pos: [ 0.57, 3.02,  0.04], zone: 'temple' },
        { pos: [ 0.55, 2.89, -0.18], zone: 'temple' },
        ..._getRearAndStyleSlots(style),
    ];

    const maxKeep = Math.min(25, Math.max(20, slots.length - Math.floor(rnd() * 4)));
    let placed = 0;
    for (let i = 0; i < slots.length; i++) {
        if (placed >= maxKeep) break;
        const remaining = slots.length - i;
        const needed = maxKeep - placed;
        if (remaining > needed && rnd() < 0.15) continue;

        const slot = slots[i];
        const w = 0.082 + rnd() * 0.044;
        const h = 0.080 + rnd() * 0.044;
        const d = 0.082 + rnd() * 0.044;
        const x = slot.pos[0] + (rnd() - 0.5) * 0.030 + i * 0.0005;
        let y = slot.pos[1] + (rnd() - 0.5) * 0.022 + i * 0.0004;
        if (slot.zone === 'front') {
            y = Math.max(y, 3.065 + h * 0.5);
        }
        const z = slot.pos[2] + (rnd() - 0.5) * 0.026 + i * 0.0004;
        const safe = _resolveNonCoplanar([w, h, d, x, y, z], planes, _getReliefNudgeDir(slot));
        _addSpec(group, opts, _pickZoneColor(slot.zone, palette, rnd, hiCol), safe);
        placed++;
    }
}

/** @type {Record<string, (g:VoxelGroup, o:HairBuildOpts) => void>} */
const _HAIR_BUILDERS = {
    short:    (g, o) => _addShortHair(g, o),
    curly:    (g, o) => _addCurlyHair(g, o, false),
    wavy:     (g, o) => _addCurlyHair(g, o, true),
    long:     (g, o) => _addLongHair(g, o, false),
    flowing:  (g, o) => _addLongHair(g, o, true),
    spiky:    (g, o) => _addSpikyHair(g, o),
    ponytail: (g, o) => _addPonytailHair(g, o),
    bun:      (g, o) => _addBunHair(g, o),
    braids:   (g, o) => _addBraidsHair(g, o),
};

// ─── Facial hair silhouettes ─────────────────────────────────────────────────

/**
 * Sculpted mustache sitting above the mouth (`y: 2.40, z: 0.51`).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {boolean} [thick=false]
 * @param {boolean} [addRelief=false]
 */
function _addMustache(group, opts, thick = false, addRelief = false) {
    const { palette, tier, rnd } = opts;
    const z = thick ? 0.52 : 0.51;
    const h = thick ? 0.09 : 0.075;
    if (tier === 'minimum') {
        _addBoxes(group, opts, palette.midCol, [
            [0.34, h, 0.08, 0, 2.40, z],
        ]);
        return;
    }
    const j = (rnd() - 0.5) * 0.008;
    _addSpecList(group, opts, palette.midCol, [
        [0.12, 0.07, 0.07,  0,    2.42 + j, z, [0,  0,     0]],
        [0.17, h,    0.08, -0.11, 2.40,     z, [0,  0.06,  0.18]],
        [0.17, h,    0.08,  0.11, 2.40,     z, [0, -0.06, -0.18]],
    ]);
    _addSpecList(group, opts, palette.napeCol, [
        [0.11, 0.06, 0.07, -0.22, 2.38, z - 0.01, [0,  0.12,  0.30]],
        [0.11, 0.06, 0.07,  0.22, 2.38, z - 0.01, [0, -0.12, -0.30]],
    ]);
    if (addRelief && tier === 'high') {
        const left = _resolveNonCoplanar([0.07, 0.055, 0.06, -0.08, 2.425, z + 0.02], opts.planes, { dx: -1, dy: 1, dz: 1 });
        _addSpec(group, opts, palette.topCol, left);
        const right = _resolveNonCoplanar([0.07, 0.055, 0.06, 0.09, 2.425, z + 0.02], opts.planes, { dx: 1, dy: 1, dz: 1 });
        _addSpec(group, opts, palette.topCol, right);
    }
}

/**
 * Stubble: crisp deterministic micro-tufts along jaw, chin, and cheeks.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addStubble(group, opts) {
    const { palette, rnd, tier, planes } = opts;
    if (tier === 'minimum') {
        _addBoxes(group, opts, palette.napeCol, [
            [0.44, 0.055, 0.05, 0, 2.22, 0.49],
        ]);
        return;
    }
    /** @type {VoxelBoxSpec[]} */
    const napeTufts = [
        [0.11, 0.048, 0.04, -0.20, 2.255, 0.488],
        [0.14, 0.048, 0.04,  0.00, 2.205, 0.488],
        [0.11, 0.048, 0.04,  0.20, 2.255, 0.488],
    ];
    for (const s of [-1, 1]) {
        napeTufts.push([0.08, 0.10, 0.16, s * 0.48, 2.32, 0.34]);
    }
    _addBoxes(group, opts, palette.napeCol, napeTufts);
    for (let i = 0; i < 4; i++) {
        const spec = _resolveNonCoplanar([
            0.09 + rnd() * 0.04,
            0.045,
            0.05,
            -0.27 + i * 0.18,
            2.23 + rnd() * 0.05,
            0.49 + (i % 2) * 0.004,
        ], planes, { dx: 1, dy: 1, dz: 1 });
        _addSpec(group, opts, palette.midCol, spec);
    }
    if (tier === 'high') {
        /** @type {VoxelBoxSpec[]} */
        const extras = [
            [0.065, 0.045, 0.045, -0.34, 2.28, 0.486],
            [0.065, 0.045, 0.045,  0.34, 2.28, 0.486],
            [0.080, 0.042, 0.050,  0.01, 2.18, 0.492],
        ];
        for (const extra of extras) {
            const safe = _resolveNonCoplanar(extra, planes, { dx: 1, dy: 1, dz: 1 });
            _addSpec(group, opts, palette.midCol, safe);
        }
    }
}

/**
 * Goatee: mustache plus mouth-corner connectors and sculpted chin point.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addGoatee(group, opts) {
    const { palette, tier, rnd } = opts;
    _addMustache(group, opts, false);
    if (tier === 'minimum') {
        _addBoxes(group, opts, palette.midCol, [
            [0.24, 0.18, 0.09, 0, 2.22, 0.495],
        ]);
        return;
    }
    _addBoxes(group, opts, palette.midCol, [
        [0.07, 0.14, 0.07, -0.16, 2.31, 0.50],
        [0.07, 0.14, 0.07,  0.16, 2.31, 0.50],
        [0.26, 0.14, 0.10,  0,    2.21, 0.50],
    ]);
    _addBoxes(group, opts, palette.napeCol, [
        [0.20, 0.14, 0.16, 0, 2.11, 0.44],
    ]);
    if (tier === 'high') {
        /** @type {VoxelBoxSpec[]} */
        const relief = [
            [0.08 + rnd() * 0.02, 0.08, 0.08, -0.09, 2.15, 0.52],
            [0.08 + rnd() * 0.02, 0.08, 0.08,  0.09, 2.15, 0.52],
            [0.10, 0.08, 0.09, 0.00, 2.08, 0.49],
        ];
        for (const item of relief) {
            const safe = _resolveNonCoplanar(item, opts.planes, { dx: 1, dy: 1, dz: 1 });
            _addSpec(group, opts, palette.topCol, safe);
        }
    }
}

/**
 * High-tier stepped voxel relief tufts along the lower perimeter of `beard` / `full_beard`.
 * Keeps `x` strictly in `[-0.52, +0.52]` and `y >= 1.82` with zero coplanar faces.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {boolean} full
 */
function _addBeardMicroVoxelRelief(group, opts, full) {
    const { palette, rnd, planes } = opts;
    /** @type {Array<[number, number, number, 'top'|'mid'|'nape']>} */
    const beardAnchors = [
        [-0.22, 2.12, 0.49, 'nape'], [-0.10, 2.07, 0.52, 'nape'], [0.00, 2.05, 0.54, 'nape'],
        [ 0.11, 2.08, 0.52, 'nape'], [ 0.22, 2.13, 0.49, 'nape'],
        [-0.36, 2.22, 0.48, 'mid'],  [-0.18, 2.20, 0.53, 'top'],  [0.03, 2.18, 0.55, 'top'],
        [ 0.19, 2.21, 0.53, 'top'],  [ 0.36, 2.23, 0.48, 'mid'],
        [-0.43, 2.25, 0.41, 'mid'],  [ 0.43, 2.25, 0.41, 'mid'],
    ];
    /** @type {Array<[number, number, number, 'top'|'mid'|'nape']>} */
    const fullAnchors = [
        [-0.38, 2.26, 0.51, 'top'],  [-0.19, 2.23, 0.55, 'top'],  [0.02, 2.24, 0.57, 'top'],
        [ 0.21, 2.22, 0.55, 'top'],  [ 0.38, 2.26, 0.51, 'top'],
        [-0.31, 2.11, 0.49, 'mid'],  [-0.13, 2.08, 0.54, 'mid'],  [0.06, 2.06, 0.55, 'mid'],
        [ 0.24, 2.10, 0.52, 'mid'],  [ 0.35, 2.13, 0.48, 'mid'],
        [-0.20, 1.97, 0.49, 'nape'], [-0.08, 1.91, 0.52, 'nape'], [0.02, 1.88, 0.53, 'nape'],
        [ 0.10, 1.92, 0.51, 'nape'], [ 0.21, 1.98, 0.48, 'nape'],
        [-0.43, 2.24, 0.43, 'mid'],  [ 0.43, 2.24, 0.43, 'mid'],
    ];
    const anchors = full ? fullAnchors : beardAnchors;
    for (let i = 0; i < anchors.length; i++) {
        const [ax, ay, az, tone] = anchors[i];
        const w = 0.078 + rnd() * 0.036;
        const h = 0.075 + rnd() * 0.036;
        const d = 0.078 + rnd() * 0.036;
        const rawX = ax + (rnd() - 0.5) * 0.022 + i * 0.0004;
        const maxHalf = 0.515 - w * 0.5;
        const x = Math.max(-maxHalf, Math.min(maxHalf, rawX));
        const y = Math.max(1.825 + h * 0.5, ay + (rnd() - 0.5) * 0.018 + i * 0.0004);
        const z = az + (rnd() - 0.5) * 0.018 + i * 0.0004;
        const dx = x >= 0 ? -0.0022 : 0.0022;
        const safe = _resolveNonCoplanar([w, h, d, x, y, z], planes, { dx, dy: 0.0022, dz: 0.0022 });
        let col = palette.napeCol;
        if (tone === 'top') col = palette.topCol;
        else if (tone === 'mid') col = palette.midCol;
        _addSpec(group, opts, col, safe);
    }
}

/**
 * Beard: mustache, wrapping cheek sidebars, stepped jawline, and chin block.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addBeard(group, opts) {
    const { palette, rnd, tier } = opts;
    _addMustache(group, opts, false);
    if (tier === 'minimum') {
        _addBoxes(group, opts, palette.midCol, [
            [0.64, 0.16, 0.12,  0,    2.21, 0.495],
            [0.10, 0.24, 0.22, -0.48, 2.31, 0.32],
            [0.10, 0.24, 0.22,  0.48, 2.31, 0.32],
        ]);
        _addBoxes(group, opts, palette.napeCol, [
            [0.44, 0.13, 0.18, 0, 2.11, 0.42],
        ]);
        return;
    }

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
    _addBoxes(group, opts, palette.midCol, midSpecs);
    _addBoxes(group, opts, palette.napeCol, [
        [0.48,  0.14, 0.20,  0,     2.12, 0.42],
        [0.088, 0.18, 0.16, -0.482, 2.48, 0.34],
        [0.088, 0.18, 0.16,  0.482, 2.48, 0.34],
    ]);
    if (tier === 'high') {
        _addBeardMicroVoxelRelief(group, opts, false);
    }
}

/**
 * Full beard: thick dwarf/warrior multi-tier beard cascade clearing the chest.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addFullBeard(group, opts) {
    const { palette, rnd, tier } = opts;
    _addMustache(group, opts, true);
    if (tier === 'minimum') {
        _addBoxes(group, opts, palette.midCol, [
            [0.76, 0.22, 0.16,  0,    2.22, 0.49],
            [0.50, 0.22, 0.14,  0,    2.04, 0.45],
            [0.12, 0.32, 0.28, -0.49, 2.38, 0.29],
            [0.12, 0.32, 0.28,  0.49, 2.38, 0.29],
        ]);
        _addBoxes(group, opts, palette.napeCol, [
            [0.30, 0.15, 0.13, 0, 1.90, 0.47],
        ]);
        return;
    }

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
    _addBoxes(group, opts, palette.midCol, midSpecs);
    _addBoxes(group, opts, palette.napeCol, [
        [0.62, 0.18, 0.14, 0, 2.10, 0.415],
        [0.30, 0.16, 0.13, 0, 1.90, 0.47],
    ]);
    if (tier === 'high') {
        _addBeardMicroVoxelRelief(group, opts, true);
    }
}

/** @type {Record<string, (g:VoxelGroup, o:HairBuildOpts) => void>} */
const _FACIAL_BUILDERS = {
    stubble:    _addStubble,
    mustache:   (g, o) => _addMustache(g, o, false, true),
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
 * @param {'minimum'|'medium'|'high'|string} [tier='high']
 * @param {string} [seed='']
 */
export function addVoxelHair(group, colors, ctx, tier = 'high', seed = '') {
    const style = (colors?.hair_style ?? 'short').toLowerCase();
    if (style === 'bald') return;

    const normTier = _normalizeTier(tier);
    const palette = _createPalette(colors, ctx);
    const rnd = ctx.seededRnd(`${palette.base}|${style}|${normTier}|${seed}`);
    const dy = (ctx?.Y?.HEAD ?? 2.65) - 2.65;
    /** @type {HairBuildOpts} */
    const opts = { palette, rnd, ctx, dy, tier: normTier, planes: _createPlaneTracker() };

    if (style === 'hooded') {
        _addHoodedHair(group, opts, colors);
        return;
    }

    if (normTier === 'minimum') {
        _addMinimumCrownDome(group, opts);
    } else {
        _addCrownDome(group, opts);
    }

    const buildStyle = _HAIR_BUILDERS[style] ?? _HAIR_BUILDERS.short;
    buildStyle(group, opts);

    if (normTier === 'high') {
        _addHighMicroVoxelRelief(group, opts, style);
    }
}

/**
 * Add sculpted 3D voxel facial hair to `group` for humanoid characters.
 * @param {VoxelGroup} group
 * @param {VoxelHairColors|undefined} colors
 * @param {string|undefined} template
 * @param {VoxelHairContext} ctx
 * @param {'minimum'|'medium'|'high'|string} [tier='high']
 * @param {string} [seed='']
 */
export function addVoxelFacialHair(group, colors, template, ctx, tier = 'high', seed = '') {
    if (template === 'anthro_biped' || !colors?.facial_hair) return;
    const kind = colors.facial_hair.toLowerCase();
    if (kind === 'none') return;

    const buildFacial = _FACIAL_BUILDERS[kind];
    if (!buildFacial) return;

    const normTier = _normalizeTier(tier);
    const palette = _createPalette(colors, ctx);
    const rnd = ctx.seededRnd(`${palette.base}|facial|${kind}|${normTier}|${seed}`);
    const dy = (ctx?.Y?.HEAD ?? 2.65) - 2.65;
    /** @type {HairBuildOpts} */
    const opts = { palette, rnd, ctx, dy, tier: normTier, planes: _createPlaneTracker() };
    buildFacial(group, opts);
}
