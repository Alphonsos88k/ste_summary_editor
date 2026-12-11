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
 * High-tier clean symmetrical chin & jaw lock accents (no micro-confetti scatter).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {boolean} full
 */
function _addBeardAccents(group, opts, full) {
    const { palette, planes, ctx } = opts;
    const warmSoft = ctx.lighten(palette.base, 0.05);
    const chinY = full ? 1.98 : 2.13;
    const specs = [
        [0.16, 0.11, 0.07, -0.24, 2.21, 0.505],
        [0.16, 0.11, 0.07,  0.24, 2.21, 0.505],
        [0.20, 0.11, 0.08,  0.00, chinY, 0.512],
    ];
    specs.forEach((spec, idx) => {
        const safe = resolveNonCoplanar(/** @type {VoxelBoxSpec} */ (spec), planes, { dx: 1, dy: 1, dz: 1 });
        addSpec(group, opts, idx === 2 ? warmSoft : palette.topCol, safe);
    });
}

/**
 * Beard: mustache, wrapping cheek sidebars, clean low-poly jawline, and chin block.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addBeard(group, opts) {
    const { palette, tier } = opts;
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

    addBoxes(group, opts, palette.midCol, [
        [0.72, 0.16, 0.12,  0,    2.22, 0.495],
        [0.34, 0.14, 0.12,  0,    2.17, 0.508],
        [0.10, 0.26, 0.24, -0.48, 2.32, 0.32],
        [0.10, 0.26, 0.24,  0.48, 2.32, 0.32],
    ]);
    addBoxes(group, opts, palette.napeCol, [
        [0.48,  0.14, 0.20,  0,     2.12, 0.42],
        [0.088, 0.18, 0.16, -0.482, 2.48, 0.34],
        [0.088, 0.18, 0.16,  0.482, 2.48, 0.34],
    ]);
    if (tier === 'high') {
        _addBeardAccents(group, opts, false);
    }
}

/**
 * Full beard: thick dwarf/warrior multi-tier beard cascade clearing the chest.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addFullBeard(group, opts) {
    const { palette, tier } = opts;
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

    addBoxes(group, opts, palette.midCol, [
        [0.78, 0.22, 0.16,  0,    2.22,  0.49],
        [0.52, 0.23, 0.14,  0,    2.045, 0.45],
        [0.12, 0.34, 0.30, -0.49, 2.38,  0.29],
        [0.12, 0.34, 0.30,  0.49, 2.38,  0.29],
        [0.18, 0.21, 0.15, -0.38, 2.245, 0.462],
        [0.18, 0.21, 0.15,  0.38, 2.245, 0.462],
    ]);
    addBoxes(group, opts, palette.napeCol, [
        [0.62, 0.18, 0.14, 0, 2.10, 0.415],
        [0.30, 0.16, 0.13, 0, 1.90, 0.47],
    ]);
    if (tier === 'high') {
        _addBeardAccents(group, opts, true);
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
