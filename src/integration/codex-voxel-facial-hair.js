/**
 * @module codex-voxel-facial-hair
 * Sculpted voxel facial hair: mustache, stubble, goatee, beard and full beard
 * (with high-tier micro relief); addVoxelFacialHair() entry point.
 */

import { addBoxes, addSpec, addSpecList, createPalette, createPlaneTracker, normalizeTier, resolveNonCoplanar } from './codex-voxel-hair-kit.js';

/** @typedef {import('./codex-voxel-hair-kit.js').VoxelBoxSpec} VoxelBoxSpec */
/** @typedef {import('./codex-voxel-hair-kit.js').VoxelGroup} VoxelGroup */
/** @typedef {import('./codex-voxel-hair-kit.js').VoxelHairColors} VoxelHairColors */
/** @typedef {import('./codex-voxel-hair-kit.js').VoxelHairContext} VoxelHairContext */
/** @typedef {import('./codex-voxel-hair-kit.js').HairBuildOpts} HairBuildOpts */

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
        addBoxes(group, opts, palette.midCol, [
            [0.34, h, 0.08, 0, 2.40, z],
        ]);
        return;
    }
    const j = (rnd() - 0.5) * 0.008;
    addSpecList(group, opts, palette.midCol, [
        [0.12, 0.07, 0.07,  0,    2.42 + j, z, [0,  0,     0]],
        [0.17, h,    0.08, -0.11, 2.40,     z, [0,  0.06,  0.18]],
        [0.17, h,    0.08,  0.11, 2.40,     z, [0, -0.06, -0.18]],
    ]);
    addSpecList(group, opts, palette.napeCol, [
        [0.11, 0.06, 0.07, -0.22, 2.38, z - 0.01, [0,  0.12,  0.30]],
        [0.11, 0.06, 0.07,  0.22, 2.38, z - 0.01, [0, -0.12, -0.30]],
    ]);
    if (addRelief && tier === 'high') {
        const warmHi = opts.ctx.lighten(palette.base, 0.05);
        const left = resolveNonCoplanar([0.07, 0.055, 0.06, -0.08, 2.425, z + 0.02], opts.planes, { dx: -1, dy: 1, dz: 1 });
        addSpec(group, opts, warmHi, left);
        const right = resolveNonCoplanar([0.07, 0.055, 0.06, 0.09, 2.425, z + 0.02], opts.planes, { dx: 1, dy: 1, dz: 1 });
        addSpec(group, opts, warmHi, right);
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
        const bar = resolveNonCoplanar([0.46, 0.048, 0.036, 0, 2.195, 0.495], planes, { dx: 1, dy: 1, dz: 1 });
        addSpec(group, opts, baseStubble, bar, false);
        return;
    }

    for (let i = 0; i < 5; i++) {
        const x = -0.24 + i * 0.12;
        const h = 0.042 + (i === 2 ? 0.008 : 0);
        const y = 2.208 - (2 - Math.abs(i - 2)) * 0.006;
        const z = 0.493 + (i % 2) * 0.004;
        const safe = resolveNonCoplanar([0.132, h, 0.032, x, y, z], planes, { dx: 1, dy: 1, dz: 1 });
        addSpec(group, opts, baseStubble, safe, false);
    }
    const underChin = resolveNonCoplanar([0.34, 0.034, 0.075, 0, 2.178, 0.466], planes, { dx: 1, dy: 1, dz: 1 });
    addSpec(group, opts, baseStubble, underChin, false);

    if (tier === 'high') {
        /** @type {VoxelBoxSpec[]} */
        const chinAccents = [
            [0.088, 0.034, 0.030, -0.14, 2.196 + rnd() * 0.006, 0.500],
            [0.094, 0.036, 0.032,  0.01, 2.186 + rnd() * 0.006, 0.502],
            [0.088, 0.034, 0.030,  0.14, 2.196 + rnd() * 0.006, 0.500],
        ];
        for (const item of chinAccents) {
            const safe = resolveNonCoplanar(item, planes, { dx: 1, dy: 1, dz: 1 });
            addSpec(group, opts, softStubble, safe, false);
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
        addBoxes(group, opts, palette.midCol, [
            [0.24, 0.18, 0.09, 0, 2.22, 0.495],
        ]);
        return;
    }
    addBoxes(group, opts, palette.midCol, [
        [0.07, 0.14, 0.07, -0.16, 2.31, 0.50],
        [0.07, 0.14, 0.07,  0.16, 2.31, 0.50],
        [0.26, 0.14, 0.10,  0,    2.21, 0.50],
    ]);
    addBoxes(group, opts, palette.napeCol, [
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
            const safe = resolveNonCoplanar(item, opts.planes, { dx: 1, dy: 1, dz: 1 });
            addSpec(group, opts, col, safe);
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
        const safe = resolveNonCoplanar([w, h, d, x, y, z], planes, { dx, dy: 0.0022, dz: 0.0022 });
        let col = deepShade;
        if (tone === 'soft') col = warmSoft;
        else if (tone === 'mid') col = warmMid;
        else if (tone === 'shade') col = warmShade;
        addSpec(group, opts, col, safe);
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
        addBoxes(group, opts, palette.midCol, [
            [0.64, 0.16, 0.12,  0,    2.21, 0.495],
            [0.10, 0.24, 0.22, -0.48, 2.31, 0.32],
            [0.10, 0.24, 0.22,  0.48, 2.31, 0.32],
        ]);
        addBoxes(group, opts, palette.napeCol, [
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
    addBoxes(group, opts, palette.midCol, midSpecs);
    addBoxes(group, opts, palette.napeCol, [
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
        addBoxes(group, opts, palette.midCol, [
            [0.76, 0.22, 0.16,  0,    2.22,  0.49],
            [0.50, 0.21, 0.14,  0,    2.035, 0.45],
            [0.12, 0.32, 0.28, -0.49, 2.38,  0.29],
            [0.12, 0.32, 0.28,  0.49, 2.38,  0.29],
        ]);
        addBoxes(group, opts, palette.napeCol, [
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
    addBoxes(group, opts, palette.midCol, midSpecs);
    addBoxes(group, opts, palette.napeCol, [
        [0.62, 0.18, 0.14, 0, 2.10, 0.415],
        [0.30, 0.16, 0.13, 0, 1.90, 0.47],
    ]);
    for (let i = 0; i < 4; i++) {
        const even = i % 2 === 0;
        const tuft = resolveNonCoplanar([
            0.172,
            0.12 + rnd() * 0.04,
            even ? 0.088 : 0.096,
            -0.27 + i * 0.18,
            2.16 + i * 0.005,
            even ? 0.532 : 0.54,
        ], opts.planes, { dx: 1, dy: 1, dz: 1 });
        addSpec(group, opts, palette.midCol, tuft);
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

    const normTier = normalizeTier(tier);
    const palette = createPalette(colors, ctx);
    const rnd = ctx.seededRnd(`${palette.base}|facial|${kind}|${normTier}|${seed}`);
    const dy = (ctx?.Y?.HEAD ?? 2.65) - 2.65;
    /** @type {HairBuildOpts} */
    const opts = {
        palette,
        rnd,
        ctx,
        dy,
        tier: normTier,
        planes: createPlaneTracker(),
        skin: colors?.skin,
    };
    buildFacial(group, opts);
}
