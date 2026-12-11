/**
 * @module codex-voxel-hair-short
 * Short hair style builders: short, messy, fade, bangs, mohawk and spiky.
 */

import { addBoxes, addSpec, addSpecList, resolveNonCoplanar } from './codex-voxel-hair-kit.js';

/** @typedef {import('./codex-voxel-hair-kit.js').VoxelBoxSpec} VoxelBoxSpec */
/** @typedef {import('./codex-voxel-hair-kit.js').VoxelGroup} VoxelGroup */
/** @typedef {import('./codex-voxel-hair-kit.js').HairBuildOpts} HairBuildOpts */

// ─── Style silhouettes ───────────────────────────────────────────────────────

/**
 * Short hair: streamlined fringe at `minimum`; sculpted crown tufts & bangs at `medium`/`high`.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
export function addShortHair(group, opts) {
    const { palette, rnd, tier } = opts;
    if (tier === 'minimum') {
        addSpecList(group, opts, palette.midCol, [
            [0.38, 0.11, 0.11, -0.24, 3.04, 0.488],
            [0.40, 0.11, 0.12,  0.22, 3.05, 0.496],
        ], false);
        addBoxes(group, opts, palette.napeCol, [
            [0.32, 0.12, 0.11, 0, 2.49, -0.52],
        ]);
        return;
    }

    const jx = (rnd() - 0.5) * 0.02;
    const jz = (rnd() - 0.5) * 0.02;
    const dh = rnd() * 0.014;
    addSpecList(group, opts, palette.topCol, [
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
        const safe = resolveNonCoplanar(bang, opts.planes, { dx: 0.0021, dy: 0.0021, dz: 0.0021 });
        addSpec(group, opts, palette.midCol, safe, true);
    }
    addSpec(group, opts, palette.midCol, [0.18, 0.11, 0.10, -0.25 + jx * 0.5, 2.985, 0.51, [0.06, 0.08, -0.18]]);
    addBoxes(group, opts, palette.napeCol, [
        [0.32, 0.14, 0.12, 0, 2.45, -0.52],
    ]);
}

/**
 * Messy / tousled hair: jagged asymmetric diagonal locks across crown, forehead, and temples.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
export function addMessyHair(group, opts) {
    const { palette, rnd, tier } = opts;
    const flip = rnd() > 0.5 ? 1 : -1;
    if (tier === 'minimum') {
        addSpecList(group, opts, palette.topCol, [
            [0.30, 0.16, 0.34, -0.18 * flip, 3.31,  0.10, [ 0.26,  0.22 * flip,  0.32 * flip]],
            [0.28, 0.16, 0.34,  0.20 * flip, 3.34, -0.10, [-0.24, -0.20 * flip, -0.34 * flip]],
            [0.26, 0.15, 0.30,  0.04 * flip, 3.37,  0.04, [ 0.14,  0.30 * flip, -0.26 * flip]],
        ]);
        addSpecList(group, opts, palette.midCol, [
            [0.26, 0.13, 0.12, -0.22, 3.03, 0.495, [0.06,  0.10,  0.24]],
            [0.26, 0.14, 0.12,  0.21, 3.04, 0.502, [0.08, -0.12, -0.26]],
            [0.14, 0.24, 0.16, -0.56, 2.98, 0.16,  [0.08,  0.14,  0.36]],
            [0.14, 0.24, 0.16,  0.56, 2.97, -0.10, [-0.10, -0.14, -0.38]],
        ]);
        addSpec(group, opts, palette.napeCol, [0.36, 0.16, 0.14, 0, 2.53, -0.55, [-0.36, 0, 0]]);
        return;
    }

    const jx = (rnd() - 0.5) * 0.03;
    const jz = (rnd() - 0.5) * 0.03;
    addSpecList(group, opts, palette.topCol, [
        [0.22, 0.16, 0.34, -0.22 * flip + jx, 3.34,  0.18 + jz, [ 0.26,  0.26 * flip,  0.34 * flip]],
        [0.22, 0.17, 0.34,  0.20 * flip - jx, 3.37,  0.06 - jz, [ 0.18, -0.28 * flip, -0.36 * flip]],
        [0.24, 0.18, 0.32, -0.04 * flip + jx, 3.41, -0.04 + jz, [-0.18,  0.32 * flip,  0.28 * flip]],
        [0.20, 0.16, 0.30, -0.26 * flip,      3.33, -0.22,      [-0.30,  0.20 * flip,  0.38 * flip]],
        [0.20, 0.16, 0.30,  0.25 * flip,      3.34, -0.24,      [-0.28, -0.24 * flip, -0.36 * flip]],
    ]);
    addSpecList(group, opts, palette.midCol, [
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
    addSpecList(group, opts, palette.napeCol, [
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
export function addFadeHair(group, opts) {
    const { palette, rnd, tier } = opts;
    const sweep = rnd() > 0.5 ? 1 : -1;
    if (tier === 'minimum') {
        addBoxes(group, opts, palette.midCol, [
            [0.94, 0.10, 0.96, 0, 3.24, 0.01],
        ]);
        addBoxes(group, opts, palette.topCol, [
            [0.82, 0.22, 0.92, 0, 3.38, 0.04],
        ]);
        addSpec(group, opts, palette.topCol, [0.78, 0.16, 0.26, 0, 3.36, 0.45, [-0.20, 0, 0]]);
        return;
    }

    addBoxes(group, opts, palette.midCol, [
        [0.94, 0.11, 0.98, 0, 3.24, 0.02],
    ]);
    addSpecList(group, opts, palette.midCol, [
        [0.78, 0.16, 0.34, -0.02 * sweep, 3.33, -0.26, [-0.14, 0.08 * sweep, -0.06 * sweep]],
        [0.16, 0.12, 0.72,  0.44 * sweep, 3.28,  0.04, [ 0.06, 0.08 * sweep, -0.16 * sweep]],
    ]);
    addSpecList(group, opts, palette.topCol, [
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
export function addBangsHair(group, opts) {
    const { palette, rnd, tier } = opts;
    if (tier === 'minimum') {
        const leftBang = resolveNonCoplanar([0.41, 0.16, 0.11, -0.25, 2.99, 0.502], opts.planes, { dx: -1, dy: 1, dz: 1 });
        const rightBang = resolveNonCoplanar([0.41, 0.16, 0.11, 0.25, 2.99, 0.506], opts.planes, { dx: 1, dy: 1, dz: 1 });
        addSpec(group, opts, palette.midCol, leftBang, false);
        addSpec(group, opts, palette.midCol, rightBang, false);
        addBoxes(group, opts, palette.midCol, [
            [0.12, 0.34, 0.16, -0.525, 2.64, 0.28],
            [0.12, 0.34, 0.16,  0.525, 2.64, 0.28],
        ]);
        addBoxes(group, opts, palette.napeCol, [
            [0.98, 0.36, 0.14, 0, 2.52, -0.535],
        ]);
        return;
    }

    const partBias = (rnd() - 0.5) * 0.03;
    const upperLeft = resolveNonCoplanar([0.45, 0.11, 0.11, -0.24 + partBias * 0.4, 3.105, 0.502], opts.planes, { dx: -1, dy: 1, dz: 1 });
    const upperRight = resolveNonCoplanar([0.45, 0.11, 0.11, 0.24 + partBias * 0.4, 3.105, 0.506], opts.planes, { dx: 1, dy: 1, dz: 1 });
    addSpec(group, opts, palette.topCol, upperLeft);
    addSpec(group, opts, palette.topCol, upperRight);
    addSpecList(group, opts, palette.midCol, [
        [0.32, 0.165, 0.13, -0.21 + partBias, 3.015, 0.515, [0.07,  0.10,  0.14]],
        [0.32, 0.165, 0.13,  0.21 + partBias, 3.015, 0.515, [0.07, -0.10, -0.14]],
        [0.20, 0.175, 0.12, -0.37,            3.008, 0.495, [0.05,  0.14,  0.08]],
        [0.20, 0.175, 0.12,  0.37,            3.008, 0.495, [0.05, -0.14, -0.08]],
    ]);
    addSpecList(group, opts, palette.topCol, [
        [0.14, 0.11, 0.11, -0.12 + partBias, 3.07, 0.525, [0.08,  0.06,  0.10]],
        [0.14, 0.11, 0.11,  0.12 + partBias, 3.07, 0.525, [0.08, -0.06, -0.10]],
    ]);
    for (const s of [-1, 1]) {
        addSpec(group, opts, palette.midCol,  [0.13, 0.32, 0.17, s * 0.518, 2.86, 0.32, [0.06, -s * 0.10, s * 0.06]]);
        addSpec(group, opts, palette.napeCol, [0.11, 0.30, 0.14, s * 0.49,  2.55, 0.37, [0.08, -s * 0.12, s * 0.08]]);
    }
    for (let i = 0; i < 5; i++) {
        const x = -0.36 + i * 0.18;
        const h = 0.44 + (2 - Math.abs(i - 2)) * 0.025;
        addSpec(group, opts, palette.midCol,  [0.21, h, 0.14, x, 2.62, -0.56, [-0.06, 0, (i - 2) * 0.02]]);
        addSpec(group, opts, palette.napeCol, [0.19, h * 0.86, 0.11, x, 2.56, -0.52, [-0.04, 0, 0]]);
    }
}

/**
 * Mohawk: bare shaved sides (`_addMohawkCrown`) plus tall dorsal crest ridge (`y = 3.18..3.58`).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
export function addMohawkHair(group, opts) {
    const { palette, rnd, tier } = opts;
    if (tier === 'minimum') {
        addBoxes(group, opts, palette.topCol, [
            [0.21, 0.36, 1.04, 0, 3.40, -0.02],
        ]);
        addSpec(group, opts, palette.topCol, [0.19, 0.24, 0.22, 0, 3.36, 0.44, [0.22, 0, 0]]);
        addSpec(group, opts, palette.napeCol, [0.18, 0.32, 0.18, 0, 2.96, -0.54, [-0.26, 0, 0]]);
        return;
    }

    const jz = (rnd() - 0.5) * 0.05;
    addBoxes(group, opts, palette.midCol, [
        [0.22, 0.12, 0.99, 0, 3.24, -0.015],
    ]);
    addSpecList(group, opts, palette.topCol, [
        [0.18, 0.30, 0.22, 0, 3.34,  0.41, [ 0.26, 0,  jz * 0.5]],
        [0.20, 0.35, 0.23, 0, 3.41,  0.19, [ 0.10, 0, -jz]],
        [0.21, 0.37, 0.24, 0, 3.42, -0.04, [-0.04, 0,  jz]],
        [0.20, 0.34, 0.23, 0, 3.38, -0.27, [-0.18, 0, -jz]],
    ]);
    addSpecList(group, opts, palette.midCol, [
        [0.19, 0.30, 0.21, 0, 3.22, -0.49, [-0.48, 0, 0]],
        [0.17, 0.28, 0.18, 0, 2.92, -0.56, [-0.62, 0, 0]],
    ]);
    addSpec(group, opts, palette.napeCol, [0.15, 0.26, 0.16, 0, 2.61, -0.56, [-0.68, 0, 0]]);
}

/**
 * Streamlined spiky silhouette for `minimum` tier.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMinimumSpikyHair(group, opts) {
    const { palette } = opts;
    addSpecList(group, opts, palette.topCol, [
        [0.20, 0.38, 0.20, 0, 3.51, -0.02, [-0.14, 0.08, 0.04]],
    ]);
    addSpecList(group, opts, palette.midCol, [
        [0.16, 0.28, 0.16, -0.53, 3.12,  0.08, [ 0.06, 0,  0.54]],
        [0.16, 0.28, 0.16,  0.53, 3.12,  0.08, [ 0.06, 0, -0.54]],
    ]);
    addSpecList(group, opts, palette.midCol, [
        [0.26, 0.13, 0.12, -0.22, 3.06, 0.495],
        [0.26, 0.13, 0.12,  0.22, 3.06, 0.502],
    ], false);
    addSpec(group, opts, palette.napeCol, [0.18, 0.26, 0.16, 0, 2.74, -0.55, [-0.52, 0, 0]]);
}

/**
 * Spiky hair: crown dome with angled wedge spikes radiating upward and outward.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
export function addSpikyHair(group, opts) {
    if (opts.tier === 'minimum') {
        _addMinimumSpikyHair(group, opts);
        return;
    }
    const { palette, rnd } = opts;
    const jx = (rnd() - 0.5) * 0.025;
    const jz = (rnd() - 0.5) * 0.025;
    const jrot = (rnd() - 0.5) * 0.06;
    addSpecList(group, opts, palette.topCol, [
        [0.18, 0.44, 0.20,  0.00 + jx, 3.53, -0.02 + jz, [-0.14 + jrot,  0.12,  0.04]],
        [0.16, 0.36, 0.18, -0.22 + jx, 3.46,  0.16 - jz, [ 0.24, -0.15,  0.34 + jrot]],
        [0.16, 0.36, 0.18,  0.22 - jx, 3.46,  0.16 + jz, [ 0.24,  0.15, -0.34 - jrot]],
        [0.17, 0.38, 0.18, -0.24,      3.44, -0.24,      [-0.32,  0.18,  0.30]],
        [0.17, 0.38, 0.18,  0.24,      3.44, -0.24,      [-0.32, -0.18, -0.30]],
        [0.186, 0.35, 0.18, 0.00,      3.42, -0.36,      [-0.46,  0.00,  0.00]],
    ]);
    addSpecList(group, opts, palette.midCol, [
        [0.15, 0.32, 0.16, -0.53, 3.12,  0.10, [ 0.06,  0.00,  0.58]],
        [0.15, 0.32, 0.16,  0.53, 3.12,  0.10, [ 0.06,  0.00, -0.58]],
        [0.14, 0.28, 0.16, -0.52, 3.04, -0.30, [-0.36,  0.00,  0.46]],
        [0.14, 0.28, 0.16,  0.52, 3.04, -0.30, [-0.36,  0.00, -0.46]],
        [0.14, 0.20, 0.12, -0.28, 3.04,  0.50, [ 0.20,  0.10,  0.22]],
        [0.14, 0.19, 0.12,  0.04, 3.06,  0.51, [ 0.24, -0.08, -0.12]],
        [0.13, 0.19, 0.12,  0.30, 3.03,  0.49, [ 0.18, -0.12, -0.24]],
    ]);
    addSpecList(group, opts, palette.napeCol, [
        [0.14, 0.26, 0.15, -0.26, 2.76, -0.54, [-0.52, 0.00,  0.24]],
        [0.15, 0.28, 0.15,  0.00, 2.72, -0.55, [-0.56, 0.00,  0.00]],
        [0.14, 0.26, 0.15,  0.26, 2.76, -0.54, [-0.52, 0.00, -0.24]],
    ]);
}
