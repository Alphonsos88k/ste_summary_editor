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
 * @property {string} [hood]
 * @property {string} [skin]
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
 * @property {string} [skin]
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

/** @type {Record<string, string>} */
const _STYLE_ALIASES = {
    messy_short:   'messy',
    tousled:       'messy',
    undercut:      'fade',
    pompadour:     'fade',
    curtain:       'bangs',
    curtain_bangs: 'bangs',
    fringe:        'bangs',
};

/**
 * Normalize hair style name and resolve aliases to canonical builder keys.
 * @param {string|undefined} rawStyle
 * @returns {string}
 */
function _normalizeStyle(rawStyle) {
    const key = String(rawStyle ?? 'short').toLowerCase().trim();
    return _STYLE_ALIASES[key] ?? key;
}

/**
 * Derive 3-tone directional shading colors and accent color from character spec.
 * Keeps highlights hue-safe (`+0.08`) and base rich (`midCol = base`).
 * @param {VoxelHairColors|undefined} colors
 * @param {VoxelHairContext} ctx
 * @returns {HairPalette}
 */
function _createPalette(colors, ctx) {
    const base = colors?.hair || '#6b4423';
    return {
        base,
        topCol:  ctx.lighten(base, 0.08),
        midCol:  base,
        napeCol: ctx.darken(base, 0.14),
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

/**
 * Dedicated lightweight buzzed skin-fade sides and back (`w = 0.04`) for `fade`.
 * Hugs head tightly (`|x| <= 0.541`) so the tall swept top volume dominates the silhouette.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addFadeCrown(group, opts) {
    const { palette, tier } = opts;
    const baseCap = _resolveNonCoplanar(
        [0.92, 0.06, 0.94, 0, 3.182, -0.01],
        opts.planes,
        { dx: 1, dy: 1, dz: 1 }
    );
    _addBoxes(group, opts, palette.midCol, [baseCap]);

    /** @type {VoxelBoxSpec[]} */
    const fadeSpecs = [
        [0.92, 0.21, 0.04, 0, 3.04, -0.521],
        [0.78, 0.16, 0.032, 0, 2.85, -0.517],
    ];
    if (tier !== 'minimum') {
        fadeSpecs.push([0.56, 0.14, 0.026, 0, 2.69, -0.514]);
    }
    for (const s of [-1, 1]) {
        fadeSpecs.push(
            [0.04, 0.21, 0.92, s * 0.521, 3.04, -0.02],
            [0.032, 0.16, 0.84, s * 0.517, 2.85, -0.04]
        );
        if (tier !== 'minimum') {
            fadeSpecs.push([0.028, 0.16, 0.16, s * 0.515, 2.66, 0.30]);
        }
    }
    _addBoxes(group, opts, palette.napeCol, fadeSpecs);
}

/**
 * Minimal center scalp & nape strip for `mohawk`, leaving sides/temples completely bare.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMohawkCrown(group, opts) {
    const { palette } = opts;
    const topStrip = _resolveNonCoplanar(
        [0.24, 0.055, 0.96, 0, 3.18, -0.01],
        opts.planes,
        { dx: 1, dy: 1, dz: 1 }
    );
    const napeMid = _resolveNonCoplanar(
        [0.20, 0.32, 0.10, 0, 2.94, -0.516],
        opts.planes,
        { dx: 1, dy: 1, dz: -1 }
    );
    const napeLow = _resolveNonCoplanar(
        [0.16, 0.28, 0.09, 0, 2.62, -0.513],
        opts.planes,
        { dx: 1, dy: 1, dz: -1 }
    );
    _addBoxes(group, opts, palette.midCol, [topStrip, napeMid]);
    _addBoxes(group, opts, palette.napeCol, [napeLow]);
}

/**
 * Compact stepped scalp base for `minimum` tier `messy` hair (avoids flat brick cap).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMessyMinimumCrown(group, opts) {
    const { palette } = opts;
    _addBoxes(group, opts, palette.topCol, [
        [0.98, 0.12, 0.98, 0, 3.212, -0.01],
    ]);
    /** @type {VoxelBoxSpec[]} */
    const midSpecs = [
        [0.96, 0.24, 0.13, 0, 2.99, -0.52],
    ];
    for (const s of [-1, 1]) {
        midSpecs.push(
            [0.11, 0.28, 0.78, s * 0.522, 2.97, -0.025],
            [0.10, 0.20, 0.18, s * 0.512, 2.67, 0.28]
        );
    }
    _addBoxes(group, opts, palette.midCol, midSpecs);
    _addBoxes(group, opts, palette.napeCol, [
        [0.78, 0.22, 0.11, 0, 2.72, -0.515],
    ]);
}

/**
 * Select the appropriate crown/scalp foundation for the canonical hairstyle and tier.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {string} style
 */
function _addCrownForStyle(group, opts, style) {
    if (style === 'mohawk') {
        _addMohawkCrown(group, opts);
        return;
    }
    if (style === 'fade') {
        _addFadeCrown(group, opts);
        return;
    }
    if (style === 'messy') {
        if (opts.tier === 'minimum') {
            _addMessyMinimumCrown(group, opts);
        } else {
            _addDomeBase(group, opts);
            _addSideAndNape(group, opts);
        }
        return;
    }
    if (opts.tier === 'minimum') {
        _addMinimumCrownDome(group, opts);
    } else {
        _addCrownDome(group, opts);
    }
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
 * Render one horizontal tier of the long back hair cascade (7-strand wide waterfall).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {{ y:number, h:number, z:number, rx:number, taper:number, w:number, d:number, spread?:number }} tierCfg
 */
function _addLongBackTier(group, opts, tierCfg) {
    const { palette, rnd } = opts;
    const { y, h, z, rx, taper, w, d, spread = 0.175 } = tierCfg;
    for (let i = 0; i < 7; i++) {
        const x = (i - 3) * spread;
        const centerDrop = (3 - Math.abs(i - 3)) * taper;
        const strandH = h + centerDrop + Math.floor(rnd() * 4) * 0.008;
        const strandY = y - centerDrop * 0.38 + (i % 2) * 0.008;
        const rz = (i - 3) * 0.024;
        const zMid = z - (i % 2) * 0.014;
        const zNape = z + 0.055 - (i % 2) * 0.012;
        _addSpec(group, opts, palette.midCol, [w, strandH, d, x, strandY, zMid, [rx, 0, rz]]);
        _addSpec(group, opts, palette.napeCol, [w - 0.024, strandH * 0.84, d * 0.72, x, strandY - 0.012, zNape, [rx, 0, rz]]);
    }
}

/**
 * Streamlined long/flowing silhouette for `minimum` tier (`y = 1.15..3.05`).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {boolean} flowing
 */
function _addMinimumLongHair(group, opts, flowing) {
    const { palette } = opts;
    const backW = flowing ? 1.24 : 1.14;
    _addSpecList(group, opts, palette.midCol, [
        [0.34, 0.12, 0.12, -0.25, 3.045, 0.492],
        [0.34, 0.12, 0.12,  0.25, 3.045, 0.498],
    ], false);
    /** @type {VoxelBoxSpec[]} */
    const midSpecs = [
        [backW, 0.86, 0.15, 0, 2.55, -0.58],
    ];
    /** @type {VoxelBoxSpec[]} */
    const napeSpecs = [
        [backW + 0.06, 0.98, 0.14, 0, 1.65, -0.64],
    ];
    for (const s of [-1, 1]) {
        midSpecs.push(
            [0.14, 0.76, 0.16, s * 0.54, 2.52,  0.26],
            [0.13, 0.54, 0.12, s * 0.44, 1.87,  0.51],
            [0.16, 0.88, 0.15, s * 0.64, 2.15, -0.56]
        );
    }
    _addBoxes(group, opts, palette.midCol, midSpecs);
    _addBoxes(group, opts, palette.napeCol, napeSpecs);
}

/**
 * Long / flowing hair: parted swept bangs, front chest locks, outer-shoulder flares,
 * and deep 4-tier wide back waterfall (`y = 1.15..3.05`) unmistakable from front 3/4 view.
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
    const taper = flowing ? 0.042 : 0.028;
    const spread = flowing ? 0.185 : 0.172;
    _addSpecList(group, opts, palette.midCol, [
        [0.24, 0.14, 0.13, -0.28, 3.03,  0.49, [0.06,  0.10,  0.16]],
        [0.24, 0.14, 0.13,  0.28, 3.03,  0.49, [0.06, -0.10, -0.16]],
        [0.14, 0.13, 0.11, -0.40, 2.985, 0.47, [0.04,  0.14,  0.10]],
        [0.14, 0.13, 0.11,  0.40, 2.985, 0.47, [0.04, -0.14, -0.10]],
    ]);
    for (const s of [-1, 1]) {
        const sideFlare = flowing ? -s * 0.07 : -s * 0.035;
        const wingFlare = flowing ? -s * 0.12 : -s * 0.08;
        _addSpec(group, opts, palette.midCol,  [0.155, 0.48, 0.18, s * 0.545, 2.68,  0.22, [0.04, 0, sideFlare]]);
        _addSpec(group, opts, palette.midCol,  [0.15,  0.34, 0.17, s * 0.555, 2.30,  0.29, [0.06, 0, sideFlare]]);
        _addSpec(group, opts, palette.midCol,  [0.14,  0.34, 0.12, s * 0.45,  1.99,  0.515, [0.04, 0, sideFlare]]);
        _addSpec(group, opts, palette.napeCol, [0.125, 0.30, 0.115, s * 0.44, 1.71,  0.515, [0.04, 0, sideFlare * 0.6]]);
        _addSpec(group, opts, palette.midCol,  [0.17,  0.56, 0.15, s * 0.63,  2.38, -0.56,  [0.05, 0, wingFlare]]);
        _addSpec(group, opts, palette.napeCol, [0.18,  0.58, 0.15, s * 0.69,  1.84, -0.59,  [0.06, 0, wingFlare]]);
        _addSpec(group, opts, palette.napeCol, [0.12,  0.34, 0.14, s * 0.515, 2.32,  0.04, [0.03, 0, 0]]);
    }
    _addLongBackTier(group, opts, { y: 2.74, h: 0.54, z: -0.585, rx: 0.06 + rxBoost, taper: 0.015, w: 0.212, d: 0.142, spread });
    _addLongBackTier(group, opts, { y: 2.24, h: 0.56, z: -0.635, rx: 0.09 + rxBoost, taper: 0.022, w: 0.216, d: 0.140, spread: spread + 0.008 });
    _addLongBackTier(group, opts, { y: 1.74, h: 0.54, z: -0.695, rx: 0.11 + rxBoost, taper: 0.030, w: 0.214, d: 0.136, spread: spread + 0.014 });
    _addLongBackTier(group, opts, { y: 1.40, h: 0.36, z: -0.755, rx: 0.14 + rxBoost, taper,        w: 0.204, d: 0.130, spread });
}

/**
 * Messy / tousled hair: jagged asymmetric diagonal locks across crown, forehead, and temples.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMessyHair(group, opts) {
    const { palette, rnd, tier } = opts;
    const flip = rnd() > 0.5 ? 1 : -1;
    if (tier === 'minimum') {
        _addSpecList(group, opts, palette.topCol, [
            [0.30, 0.16, 0.34, -0.18 * flip, 3.31,  0.10, [ 0.26,  0.22 * flip,  0.32 * flip]],
            [0.28, 0.16, 0.34,  0.20 * flip, 3.34, -0.10, [-0.24, -0.20 * flip, -0.34 * flip]],
            [0.26, 0.15, 0.30,  0.04 * flip, 3.37,  0.04, [ 0.14,  0.30 * flip, -0.26 * flip]],
        ]);
        _addSpecList(group, opts, palette.midCol, [
            [0.26, 0.13, 0.12, -0.22, 3.03, 0.495, [0.06,  0.10,  0.24]],
            [0.26, 0.14, 0.12,  0.21, 3.04, 0.502, [0.08, -0.12, -0.26]],
            [0.14, 0.24, 0.16, -0.56, 2.98, 0.16,  [0.08,  0.14,  0.36]],
            [0.14, 0.24, 0.16,  0.56, 2.97, -0.10, [-0.10, -0.14, -0.38]],
        ]);
        _addSpec(group, opts, palette.napeCol, [0.36, 0.16, 0.14, 0, 2.53, -0.55, [-0.36, 0, 0]]);
        return;
    }

    const jx = (rnd() - 0.5) * 0.03;
    const jz = (rnd() - 0.5) * 0.03;
    _addSpecList(group, opts, palette.topCol, [
        [0.22, 0.16, 0.34, -0.22 * flip + jx, 3.34,  0.18 + jz, [ 0.26,  0.26 * flip,  0.34 * flip]],
        [0.22, 0.17, 0.34,  0.20 * flip - jx, 3.37,  0.06 - jz, [ 0.18, -0.28 * flip, -0.36 * flip]],
        [0.24, 0.18, 0.32, -0.04 * flip + jx, 3.41, -0.04 + jz, [-0.18,  0.32 * flip,  0.28 * flip]],
        [0.20, 0.16, 0.30, -0.26 * flip,      3.33, -0.22,      [-0.30,  0.20 * flip,  0.38 * flip]],
        [0.20, 0.16, 0.30,  0.25 * flip,      3.34, -0.24,      [-0.28, -0.24 * flip, -0.36 * flip]],
    ]);
    _addSpecList(group, opts, palette.midCol, [
        [0.19, 0.14, 0.28,  0.28 * flip,      3.29,  0.22,      [ 0.24, -0.18 * flip, -0.40 * flip]],
        [0.20, 0.14, 0.26, -0.30 * flip,      3.28, -0.02,      [ 0.08,  0.22 * flip,  0.42 * flip]],
        [0.21, 0.15, 0.28,  0.04 * flip,      3.31, -0.34,      [-0.38,  0.10 * flip, -0.22 * flip]],
        [0.18, 0.14, 0.12, -0.33,             3.03,  0.495,     [ 0.12,  0.14,         0.26]],
        [0.19, 0.14, 0.12, -0.13,             3.04,  0.508,     [ 0.14, -0.10,        -0.22]],
        [0.18, 0.13, 0.12,  0.10,             3.06,  0.505,     [ 0.12,  0.12,         0.24]],
        [0.19, 0.14, 0.12,  0.32,             3.03,  0.492,     [ 0.10, -0.14,        -0.26]],
        [0.14, 0.22, 0.16, -0.57,             3.02,  0.22,      [ 0.12,  0.18,         0.42]],
        [0.14, 0.22, 0.16,  0.57,             3.00,  0.20,      [ 0.10, -0.18,        -0.44]],
        [0.14, 0.22, 0.16, -0.56,             2.94, -0.22,      [-0.18, -0.16,         0.40]],
        [0.14, 0.22, 0.16,  0.56,             2.96, -0.24,      [-0.16,  0.16,        -0.42]],
    ]);
    _addSpecList(group, opts, palette.napeCol, [
        [0.18, 0.18, 0.14, -0.26, 2.54, -0.54, [-0.40,  0.12,  0.22]],
        [0.20, 0.19, 0.14,  0.02, 2.50, -0.55, [-0.44, -0.06, -0.12]],
        [0.18, 0.18, 0.14,  0.26, 2.54, -0.54, [-0.40, -0.12, -0.22]],
    ]);
}

/**
 * Fade / undercut / pompadour: tight skin-fade sides crowned by tall swept top volume (`y = 3.12..3.52`).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addFadeHair(group, opts) {
    const { palette, rnd, tier } = opts;
    const sweep = rnd() > 0.5 ? 1 : -1;
    if (tier === 'minimum') {
        _addBoxes(group, opts, palette.midCol, [
            [0.94, 0.10, 0.96, 0, 3.24, 0.01],
        ]);
        _addBoxes(group, opts, palette.topCol, [
            [0.82, 0.22, 0.92, 0, 3.38, 0.04],
        ]);
        _addSpec(group, opts, palette.topCol, [0.78, 0.16, 0.26, 0, 3.36, 0.45, [-0.20, 0, 0]]);
        return;
    }

    _addBoxes(group, opts, palette.midCol, [
        [0.94, 0.11, 0.98, 0, 3.24, 0.02],
    ]);
    _addSpecList(group, opts, palette.midCol, [
        [0.78, 0.16, 0.34, -0.02 * sweep, 3.33, -0.26, [-0.14, 0.08 * sweep, -0.06 * sweep]],
        [0.16, 0.12, 0.72,  0.44 * sweep, 3.28,  0.04, [ 0.06, 0.08 * sweep, -0.16 * sweep]],
    ]);
    _addSpecList(group, opts, palette.topCol, [
        [0.84, 0.20, 0.38, 0.01 * sweep, 3.37, 0.02, [-0.18, 0.10 * sweep, -0.08 * sweep]],
        [0.80, 0.22, 0.34, 0.03 * sweep, 3.39, 0.28, [-0.24, 0.12 * sweep, -0.08 * sweep]],
        [0.74, 0.18, 0.24, 0.04 * sweep, 3.34, 0.48, [-0.28, 0.14 * sweep, -0.06 * sweep]],
        [0.24, 0.09, 0.66, -0.22 * sweep, 3.46, 0.08, [-0.18, 0.10 * sweep, -0.06 * sweep]],
        [0.24, 0.09, 0.68,  0.14 * sweep, 3.47, 0.12, [-0.20, 0.12 * sweep, -0.08 * sweep]],
    ]);
}

/**
 * Bangs / curtain fringe: heavy parted bangs drooping cleanly to `y = 2.91` (`0` eye occlusion),
 * sleek cheek-framing temple strands, and medium back volume.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addBangsHair(group, opts) {
    const { palette, rnd, tier } = opts;
    if (tier === 'minimum') {
        const leftBang = _resolveNonCoplanar([0.41, 0.16, 0.11, -0.25, 2.99, 0.502], opts.planes, { dx: -1, dy: 1, dz: 1 });
        const rightBang = _resolveNonCoplanar([0.41, 0.16, 0.11, 0.25, 2.99, 0.506], opts.planes, { dx: 1, dy: 1, dz: 1 });
        _addSpec(group, opts, palette.midCol, leftBang, false);
        _addSpec(group, opts, palette.midCol, rightBang, false);
        _addBoxes(group, opts, palette.midCol, [
            [0.12, 0.34, 0.16, -0.525, 2.64, 0.28],
            [0.12, 0.34, 0.16,  0.525, 2.64, 0.28],
        ]);
        _addBoxes(group, opts, palette.napeCol, [
            [0.98, 0.36, 0.14, 0, 2.52, -0.535],
        ]);
        return;
    }

    const partBias = (rnd() - 0.5) * 0.03;
    const upperLeft = _resolveNonCoplanar([0.45, 0.11, 0.11, -0.24 + partBias * 0.4, 3.105, 0.502], opts.planes, { dx: -1, dy: 1, dz: 1 });
    const upperRight = _resolveNonCoplanar([0.45, 0.11, 0.11, 0.24 + partBias * 0.4, 3.105, 0.506], opts.planes, { dx: 1, dy: 1, dz: 1 });
    _addSpec(group, opts, palette.topCol, upperLeft);
    _addSpec(group, opts, palette.topCol, upperRight);
    _addSpecList(group, opts, palette.midCol, [
        [0.32, 0.165, 0.13, -0.21 + partBias, 3.015, 0.515, [0.07,  0.10,  0.14]],
        [0.32, 0.165, 0.13,  0.21 + partBias, 3.015, 0.515, [0.07, -0.10, -0.14]],
        [0.20, 0.175, 0.12, -0.37,            3.008, 0.495, [0.05,  0.14,  0.08]],
        [0.20, 0.175, 0.12,  0.37,            3.008, 0.495, [0.05, -0.14, -0.08]],
    ]);
    _addSpecList(group, opts, palette.topCol, [
        [0.14, 0.11, 0.11, -0.12 + partBias, 3.07, 0.525, [0.08,  0.06,  0.10]],
        [0.14, 0.11, 0.11,  0.12 + partBias, 3.07, 0.525, [0.08, -0.06, -0.10]],
    ]);
    for (const s of [-1, 1]) {
        _addSpec(group, opts, palette.midCol,  [0.13, 0.32, 0.17, s * 0.518, 2.86, 0.32, [0.06, -s * 0.10, s * 0.06]]);
        _addSpec(group, opts, palette.napeCol, [0.11, 0.30, 0.14, s * 0.49,  2.55, 0.37, [0.08, -s * 0.12, s * 0.08]]);
    }
    for (let i = 0; i < 5; i++) {
        const x = -0.36 + i * 0.18;
        const h = 0.44 + (2 - Math.abs(i - 2)) * 0.025;
        _addSpec(group, opts, palette.midCol,  [0.21, h, 0.14, x, 2.62, -0.56, [-0.06, 0, (i - 2) * 0.02]]);
        _addSpec(group, opts, palette.napeCol, [0.19, h * 0.86, 0.11, x, 2.56, -0.52, [-0.04, 0, 0]]);
    }
}

/**
 * Mohawk: bare shaved sides (`_addMohawkCrown`) plus tall dorsal crest ridge (`y = 3.18..3.58`).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMohawkHair(group, opts) {
    const { palette, rnd, tier } = opts;
    if (tier === 'minimum') {
        _addBoxes(group, opts, palette.topCol, [
            [0.21, 0.36, 1.04, 0, 3.40, -0.02],
        ]);
        _addSpec(group, opts, palette.topCol, [0.19, 0.24, 0.22, 0, 3.36, 0.44, [0.22, 0, 0]]);
        _addSpec(group, opts, palette.napeCol, [0.18, 0.32, 0.18, 0, 2.96, -0.54, [-0.26, 0, 0]]);
        return;
    }

    const jz = (rnd() - 0.5) * 0.05;
    _addBoxes(group, opts, palette.midCol, [
        [0.22, 0.12, 0.99, 0, 3.24, -0.015],
    ]);
    _addSpecList(group, opts, palette.topCol, [
        [0.18, 0.30, 0.22, 0, 3.34,  0.41, [ 0.26, 0,  jz * 0.5]],
        [0.20, 0.35, 0.23, 0, 3.41,  0.19, [ 0.10, 0, -jz]],
        [0.21, 0.37, 0.24, 0, 3.42, -0.04, [-0.04, 0,  jz]],
        [0.20, 0.34, 0.23, 0, 3.38, -0.27, [-0.18, 0, -jz]],
    ]);
    _addSpecList(group, opts, palette.midCol, [
        [0.19, 0.30, 0.21, 0, 3.22, -0.49, [-0.48, 0, 0]],
        [0.17, 0.28, 0.18, 0, 2.92, -0.56, [-0.62, 0, 0]],
    ]);
    _addSpec(group, opts, palette.napeCol, [0.15, 0.26, 0.16, 0, 2.61, -0.56, [-0.68, 0, 0]]);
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
        [0.186, 0.35, 0.18, 0.00,      3.42, -0.36,      [-0.46,  0.00,  0.00]],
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
    const bunMain = _resolveNonCoplanar([0.42, 0.34, 0.34, jx * 0.5, 3.30 + jy * 0.5, -0.52], opts.planes, { dx: 1, dy: 1, dz: -1 });
    const bunTop = _resolveNonCoplanar([0.30, 0.24, 0.24, jx, 3.45 + jy, -0.53], opts.planes, { dx: 1, dy: 1, dz: -1 });
    const bunBase = _resolveNonCoplanar([0.32, 0.14, 0.22, 0, 3.14, -0.55], opts.planes, { dx: 1, dy: 1, dz: -1 });
    _addBoxes(group, opts, palette.midCol, [bunMain]);
    _addBoxes(group, opts, palette.topCol, [bunTop]);
    _addBoxes(group, opts, palette.napeCol, [bunBase]);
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
 * Add dark inner hood rim (`hoodDark`) and peeking hair fringe tufts underneath (`colors.hair`).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {boolean} castShadow
 * @param {string} [hoodDark]
 */
function _addHoodFringe(group, opts, castShadow, hoodDark) {
    const { palette } = opts;
    const rimCol = hoodDark || palette.napeCol;
    _addSpec(group, opts, rimCol, [0.94, 0.10, 0.12, 0, 3.09, 0.48], castShadow);
    _addBoxes(group, opts, rimCol, [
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
 * Hooded: layered cloth cowl (`colors.hood || colors.accent || base`), dark inner rim, angled brow peak, peeking fringe.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {VoxelHairColors|undefined} colors
 */
function _addHoodedHair(group, opts, colors) {
    const { ctx, tier, palette } = opts;
    const hoodCol = colors?.hood || colors?.accent || palette.base;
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
        _addHoodFringe(group, opts, false, hoodDark);
        return;
    }

    _addBoxes(group, opts, hoodLight, [[0.96, 0.12, 0.94, 0, 3.35, -0.06]]);
    _addSpecList(group, opts, hoodCol, [
        [0.34, 0.13, 0.18, -0.32, 3.14, 0.50, [0.16,  0.08,  0.14]],
        [0.34, 0.13, 0.18,  0.32, 3.14, 0.50, [0.16, -0.08, -0.14]],
    ]);
    _addSpec(group, opts, hoodLight, [0.42, 0.14, 0.22, 0, 3.16, 0.54, [0.22, 0, 0]]);
    _addSpec(group, opts, hoodDark, [0.66, 0.22, 0.26, 0, 3.22, -0.60, [-0.28, 0, 0]]);
    _addHoodFringe(group, opts, true, hoodDark);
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
 * Pick rich 3-tone directional shade for a micro-voxel relief slot without pale chalky dots.
 * @param {ReliefSlot['zone']} zone
 * @param {HairPalette} palette
 * @param {() => number} rnd
 * @returns {string}
 */
function _pickZoneColor(zone, palette, rnd) {
    const roll = rnd();
    if (zone === 'crown') {
        return roll < 0.58 ? palette.topCol : palette.midCol;
    }
    if (zone === 'front' || zone === 'temple') {
        return roll < 0.28 ? palette.topCol : palette.midCol;
    }
    return roll < 0.50 ? palette.midCol : palette.napeCol;
}

/** @type {ReliefSlot[]} */
const _CROWN_RELIEF_SLOTS = [
    { pos: [-0.28, 3.38,  0.24], zone: 'crown' },
    { pos: [-0.08, 3.45,  0.22], zone: 'crown' },
    { pos: [ 0.14, 3.44,  0.20], zone: 'crown' },
    { pos: [ 0.30, 3.37,  0.18], zone: 'crown' },
    { pos: [-0.24, 3.41, -0.06], zone: 'crown' },
    { pos: [ 0.04, 3.47, -0.04], zone: 'crown' },
    { pos: [ 0.27, 3.40, -0.09], zone: 'crown' },
    { pos: [-0.12, 3.42, -0.28], zone: 'crown' },
    { pos: [ 0.16, 3.41, -0.26], zone: 'crown' },
];

/** @type {ReliefSlot[]} */
const _FRONT_RELIEF_SLOTS = [
    { pos: [-0.36, 3.15, 0.51], zone: 'front' },
    { pos: [-0.20, 3.19, 0.53], zone: 'front' },
    { pos: [-0.04, 3.21, 0.54], zone: 'front' },
    { pos: [ 0.13, 3.20, 0.53], zone: 'front' },
    { pos: [ 0.28, 3.17, 0.52], zone: 'front' },
    { pos: [ 0.39, 3.14, 0.49], zone: 'front' },
];

/** @type {ReliefSlot[]} */
const _TEMPLE_RELIEF_SLOTS = [
    { pos: [-0.55, 3.12,  0.22], zone: 'temple' },
    { pos: [-0.57, 3.02,  0.04], zone: 'temple' },
    { pos: [-0.55, 2.89, -0.18], zone: 'temple' },
    { pos: [ 0.55, 3.12,  0.22], zone: 'temple' },
    { pos: [ 0.57, 3.02,  0.04], zone: 'temple' },
    { pos: [ 0.55, 2.89, -0.18], zone: 'temple' },
];

/** @type {ReliefSlot[]} */
const _MOHAWK_RELIEF_SLOTS = [
    { pos: [ 0.00, 3.44,  0.34], zone: 'crown' },
    { pos: [-0.04, 3.53,  0.14], zone: 'crown' },
    { pos: [ 0.03, 3.55, -0.04], zone: 'crown' },
    { pos: [-0.03, 3.50, -0.24], zone: 'crown' },
    { pos: [ 0.02, 3.31, -0.46], zone: 'rear' },
    { pos: [ 0.00, 2.96, -0.58], zone: 'rear' },
    { pos: [ 0.00, 2.66, -0.58], zone: 'style' },
];

/** @type {ReliefSlot[]} */
const _FADE_RELIEF_SLOTS = [
    { pos: [-0.26, 3.43,  0.28], zone: 'crown' },
    { pos: [ 0.02, 3.48,  0.24], zone: 'crown' },
    { pos: [ 0.26, 3.44,  0.22], zone: 'crown' },
    { pos: [-0.22, 3.46,  0.02], zone: 'crown' },
    { pos: [ 0.16, 3.49,  0.00], zone: 'crown' },
    { pos: [-0.18, 3.41, -0.22], zone: 'crown' },
    { pos: [ 0.18, 3.42, -0.24], zone: 'crown' },
    { pos: [-0.16, 3.40,  0.47], zone: 'front' },
    { pos: [ 0.16, 3.41,  0.48], zone: 'front' },
    { pos: [ 0.00, 3.16, -0.54], zone: 'rear' },
];

/**
 * Return rear/style-tailored relief slots so locks on `bun`/`ponytail`/`braids`/`long`/`messy` stay aligned.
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
            { pos: [-0.38, 2.38, -0.66], zone: 'style' },
            { pos: [ 0.38, 1.96, -0.72], zone: 'style' },
            { pos: [-0.18, 1.54, -0.76], zone: 'style' }
        );
    } else if (style === 'braids') {
        rear.push(
            { pos: [-0.41, 2.04, 0.58], zone: 'style' },
            { pos: [ 0.41, 2.04, 0.58], zone: 'style' }
        );
    } else if (style === 'messy') {
        rear.push(
            { pos: [-0.24, 2.54, -0.59], zone: 'style' },
            { pos: [ 0.24, 2.52, -0.59], zone: 'style' }
        );
    }
    return rear;
}

/**
 * Assemble style-appropriate micro-voxel relief slot array.
 * @param {string} style
 * @returns {ReliefSlot[]}
 */
function _getReliefSlots(style) {
    if (style === 'mohawk') return _MOHAWK_RELIEF_SLOTS;
    if (style === 'fade') return _FADE_RELIEF_SLOTS;
    if (style === 'bangs') {
        return [
            ..._CROWN_RELIEF_SLOTS,
            { pos: [-0.26, 3.17, 0.51], zone: 'front' },
            { pos: [ 0.26, 3.17, 0.51], zone: 'front' },
            ..._TEMPLE_RELIEF_SLOTS,
            ..._getRearAndStyleSlots(style),
        ];
    }
    return [
        ..._CROWN_RELIEF_SLOTS,
        ..._FRONT_RELIEF_SLOTS,
        ..._TEMPLE_RELIEF_SLOTS,
        ..._getRearAndStyleSlots(style),
    ];
}

/**
 * High-tier tactile micro-voxel relief pass (`0.08..0.13` cubes) in rich 3-tone shades
 * across top crown, front hairline (`y >= 3.06`), temples, and rear locks.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {string} style
 */
function _addHighMicroVoxelRelief(group, opts, style) {
    const { palette, rnd, planes } = opts;
    const slots = _getReliefSlots(style);
    const minKeep = Math.min(slots.length, 20);
    const maxKeep = Math.min(25, Math.max(minKeep, slots.length - Math.floor(rnd() * 3)));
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
        const x = slot.pos[0] + (rnd() - 0.5) * 0.026 + i * 0.0005;
        let y = slot.pos[1] + (rnd() - 0.5) * 0.020 + i * 0.0004;
        if (slot.zone === 'front') {
            y = Math.max(y, 3.065 + h * 0.5);
        }
        const z = slot.pos[2] + (rnd() - 0.5) * 0.024 + i * 0.0004;
        const safe = _resolveNonCoplanar([w, h, d, x, y, z], planes, _getReliefNudgeDir(slot));
        _addSpec(group, opts, _pickZoneColor(slot.zone, palette, rnd), safe);
        placed++;
    }
}

/** @type {Record<string, (g:VoxelGroup, o:HairBuildOpts) => void>} */
const _HAIR_BUILDERS = {
    short:    (g, o) => _addShortHair(g, o),
    messy:    (g, o) => _addMessyHair(g, o),
    fade:     (g, o) => _addFadeHair(g, o),
    bangs:    (g, o) => _addBangsHair(g, o),
    mohawk:   (g, o) => _addMohawkHair(g, o),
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
        const warmHi = opts.ctx.lighten(palette.base, 0.05);
        const left = _resolveNonCoplanar([0.07, 0.055, 0.06, -0.08, 2.425, z + 0.02], opts.planes, { dx: -1, dy: 1, dz: 1 });
        _addSpec(group, opts, warmHi, left);
        const right = _resolveNonCoplanar([0.07, 0.055, 0.06, 0.09, 2.425, z + 0.02], opts.planes, { dx: 1, dy: 1, dz: 1 });
        _addSpec(group, opts, warmHi, right);
    }
}

/**
 * Stubble: soft cohesive lower-chin and jawline shadow (`y = 2.16..2.24, x in [-0.32, +0.32]`).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addStubble(group, opts) {
    const { palette, rnd, tier, planes, ctx } = opts;
    const baseStubble = opts.skin
        ? ctx.mixColor(opts.skin, palette.napeCol, 0.44)
        : ctx.darken(palette.base, 0.06);
    const softStubble = opts.skin
        ? ctx.mixColor(opts.skin, palette.midCol, 0.34)
        : palette.midCol;

    if (tier === 'minimum') {
        const bar = _resolveNonCoplanar([0.46, 0.048, 0.036, 0, 2.195, 0.495], planes, { dx: 1, dy: 1, dz: 1 });
        _addSpec(group, opts, baseStubble, bar, false);
        return;
    }

    for (let i = 0; i < 5; i++) {
        const x = -0.24 + i * 0.12;
        const h = 0.042 + (i === 2 ? 0.008 : 0);
        const y = 2.208 - (2 - Math.abs(i - 2)) * 0.006;
        const z = 0.493 + (i % 2) * 0.004;
        const safe = _resolveNonCoplanar([0.132, h, 0.032, x, y, z], planes, { dx: 1, dy: 1, dz: 1 });
        _addSpec(group, opts, baseStubble, safe, false);
    }
    const underChin = _resolveNonCoplanar([0.34, 0.034, 0.075, 0, 2.178, 0.466], planes, { dx: 1, dy: 1, dz: 1 });
    _addSpec(group, opts, baseStubble, underChin, false);

    if (tier === 'high') {
        /** @type {VoxelBoxSpec[]} */
        const chinAccents = [
            [0.088, 0.034, 0.030, -0.14, 2.196 + rnd() * 0.006, 0.500],
            [0.094, 0.036, 0.032,  0.01, 2.186 + rnd() * 0.006, 0.502],
            [0.088, 0.034, 0.030,  0.14, 2.196 + rnd() * 0.006, 0.500],
        ];
        for (const item of chinAccents) {
            const safe = _resolveNonCoplanar(item, planes, { dx: 1, dy: 1, dz: 1 });
            _addSpec(group, opts, softStubble, safe, false);
        }
    }
}

/**
 * Goatee: mustache plus mouth-corner connectors and sculpted chin point.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addGoatee(group, opts) {
    const { palette, tier, rnd, ctx } = opts;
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
        const warmSoft = ctx.lighten(palette.base, 0.05);
        const warmShade = ctx.darken(palette.base, 0.06);
        /** @type {Array<[VoxelBoxSpec, string]>} */
        const relief = [
            [[0.08 + rnd() * 0.02, 0.07, 0.07, -0.09, 2.14, 0.515], warmShade],
            [[0.08 + rnd() * 0.02, 0.07, 0.07,  0.09, 2.14, 0.515], warmShade],
            [[0.10, 0.075, 0.08, 0.00, 2.08, 0.49], warmSoft],
        ];
        for (const [item, col] of relief) {
            const safe = _resolveNonCoplanar(item, opts.planes, { dx: 1, dy: 1, dz: 1 });
            _addSpec(group, opts, col, safe);
        }
    }
}

/**
 * High-tier stepped warm-toned voxel relief tufts along lower beard jaw and chin contours.
 * Cubes stay `0.08..0.11`, `x` strictly in `[-0.52, +0.52]`, and `y >= 1.82` with zero coplanar faces.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {boolean} full
 */
function _addBeardMicroVoxelRelief(group, opts, full) {
    const { palette, rnd, planes, ctx } = opts;
    const warmSoft = ctx.lighten(palette.base, 0.05);
    const warmMid = palette.midCol;
    const warmShade = ctx.darken(palette.base, 0.06);
    const deepShade = palette.napeCol;
    /** @type {Array<[number, number, number, 'soft'|'mid'|'shade'|'deep']>} */
    const beardAnchors = [
        [-0.23, 2.11, 0.48, 'deep'],  [-0.10, 2.06, 0.50, 'deep'],  [0.01, 2.04, 0.51, 'shade'],
        [ 0.12, 2.07, 0.50, 'deep'],  [ 0.23, 2.12, 0.48, 'deep'],
        [-0.36, 2.18, 0.47, 'shade'], [-0.17, 2.14, 0.51, 'mid'],   [0.02, 2.12, 0.52, 'soft'],
        [ 0.18, 2.15, 0.51, 'mid'],   [ 0.36, 2.19, 0.47, 'shade'],
        [-0.43, 2.24, 0.41, 'mid'],   [ 0.43, 2.24, 0.41, 'mid'],
    ];
    /** @type {Array<[number, number, number, 'soft'|'mid'|'shade'|'deep']>} */
    const fullAnchors = [
        [-0.39, 2.18, 0.47, 'shade'], [-0.26, 2.10, 0.51, 'mid'],   [-0.08, 2.07, 0.52, 'soft'],
        [ 0.10, 2.07, 0.52, 'mid'],   [ 0.27, 2.11, 0.50, 'mid'],   [ 0.39, 2.19, 0.47, 'shade'],
        [-0.24, 1.98, 0.48, 'shade'], [-0.11, 1.91, 0.50, 'deep'],  [ 0.02, 1.88, 0.51, 'deep'],
        [ 0.13, 1.92, 0.50, 'deep'],  [ 0.24, 1.99, 0.48, 'shade'],
        [-0.43, 2.23, 0.42, 'mid'],   [ 0.43, 2.23, 0.42, 'mid'],
    ];
    const anchors = full ? fullAnchors : beardAnchors;
    for (let i = 0; i < anchors.length; i++) {
        const [ax, ay, az, tone] = anchors[i];
        const w = 0.080 + rnd() * 0.030;
        const h = 0.080 + rnd() * 0.030;
        const d = 0.080 + rnd() * 0.030;
        const rawX = ax + (rnd() - 0.5) * 0.018 + i * 0.0004;
        const maxHalf = 0.515 - w * 0.5;
        const x = Math.max(-maxHalf, Math.min(maxHalf, rawX));
        const y = Math.max(1.825 + h * 0.5, ay + (rnd() - 0.5) * 0.014 + i * 0.0004);
        const z = az + (rnd() - 0.5) * 0.014 + i * 0.0004;
        const dx = x >= 0 ? -0.0022 : 0.0022;
        const safe = _resolveNonCoplanar([w, h, d, x, y, z], planes, { dx, dy: 0.0022, dz: 0.0022 });
        let col = deepShade;
        if (tone === 'soft') col = warmSoft;
        else if (tone === 'mid') col = warmMid;
        else if (tone === 'shade') col = warmShade;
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
            [0.76, 0.22, 0.16,  0,    2.22,  0.49],
            [0.50, 0.21, 0.14,  0,    2.035, 0.45],
            [0.12, 0.32, 0.28, -0.49, 2.38,  0.29],
            [0.12, 0.32, 0.28,  0.49, 2.38,  0.29],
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
    _addBoxes(group, opts, palette.midCol, midSpecs);
    _addBoxes(group, opts, palette.napeCol, [
        [0.62, 0.18, 0.14, 0, 2.10, 0.415],
        [0.30, 0.16, 0.13, 0, 1.90, 0.47],
    ]);
    for (let i = 0; i < 4; i++) {
        const even = i % 2 === 0;
        const tuft = _resolveNonCoplanar([
            0.172,
            0.12 + rnd() * 0.04,
            even ? 0.088 : 0.096,
            -0.27 + i * 0.18,
            2.16 + i * 0.005,
            even ? 0.532 : 0.54,
        ], opts.planes, { dx: 1, dy: 1, dz: 1 });
        _addSpec(group, opts, palette.midCol, tuft);
    }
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
    const style = _normalizeStyle(colors?.hair_style);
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

    _addCrownForStyle(group, opts, style);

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
    const opts = {
        palette,
        rnd,
        ctx,
        dy,
        tier: normTier,
        planes: _createPlaneTracker(),
        skin: colors?.skin,
    };
    buildFacial(group, opts);
}
