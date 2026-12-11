/**
 * @module codex-voxel-hair-kit
 * Shared hair-builder kit: JSDoc types, tier/style normalisation (style
 * aliases), 3-tone hair palette, anti-z-fighting plane tracker and box-spec
 * emit helpers.
 */

/**
 * @typedef {[number, number, number]} VoxelRot
 */

/**
 * @typedef {[number, number, number, number, number, number, VoxelRot?]} VoxelBoxSpec
 */

/**
 * @typedef {{ add: (...objs: any[]) => any, userData?: Record<string, any> }} VoxelGroup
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
export function normalizeTier(tier) {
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
export function normalizeStyle(rawStyle) {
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
export function createPalette(colors, ctx) {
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
export function createPlaneTracker() {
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
export function resolveNonCoplanar(spec, planes, dir) {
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
export function addBoxes(group, opts, color, specs) {
    for (const spec of specs) {
        _registerPlanes(opts.planes, spec);
    }
    opts.ctx.boxes(group, color, _shiftSpecs(specs, opts.dy));
}

/**
 * Resolve each axis-aligned spec against the plane tracker (so no face is
 * coplanar with the head or earlier hair boxes), then place them.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {string} color
 * @param {VoxelBoxSpec[]} specs
 * @param {NudgeDir} dir
 */
export function addSafeBoxes(group, opts, color, specs, dir) {
    for (const spec of specs) {
        addBoxes(group, opts, color, [resolveNonCoplanar(spec, opts.planes, dir)]);
    }
}

/**
 * Place a single voxel box with optional rotation and shadow flag, tracking planes.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {string} color
 * @param {VoxelBoxSpec} spec
 * @param {boolean} [castShadow=true]
 */
export function addSpec(group, opts, color, spec, castShadow = true) {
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
export function addSpecList(group, opts, color, specs, castShadow = true) {
    for (const spec of specs) {
        addSpec(group, opts, color, spec, castShadow);
    }
}
