/**
 * @module codex-voxel-hair-hood
 * Hooded "hair" style: hood shell, front fringe and high-tier hood relief.
 */

import { addBoxes, addSpec, addSpecList, resolveNonCoplanar } from './codex-voxel-hair-kit.js';

/** @typedef {import('./codex-voxel-hair-kit.js').VoxelGroup} VoxelGroup */
/** @typedef {import('./codex-voxel-hair-kit.js').NudgeDir} NudgeDir */
/** @typedef {import('./codex-voxel-hair-kit.js').VoxelHairColors} VoxelHairColors */
/** @typedef {import('./codex-voxel-hair-kit.js').HairBuildOpts} HairBuildOpts */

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
    addSpec(group, opts, rimCol, [0.94, 0.10, 0.12, 0, 3.09, 0.48], castShadow);
    addBoxes(group, opts, rimCol, [
        [0.10, 0.78, 0.14, -0.515, 2.66, 0.37],
        [0.10, 0.78, 0.14,  0.515, 2.66, 0.37],
    ]);
    if (!castShadow) {
        addSpecList(group, opts, palette.midCol, [
            [0.24, 0.11, 0.10, -0.24, 3.01, 0.495],
            [0.22, 0.11, 0.10,  0.22, 3.01, 0.502],
        ], false);
        return;
    }
    addSpecList(group, opts, palette.midCol, [
        [0.22, 0.13, 0.10, -0.26, 2.99,  0.50, [0.08,  0.06, -0.14]],
        [0.18, 0.12, 0.10,  0.22, 3.00,  0.50, [0.08, -0.06,  0.12]],
        [0.09, 0.14, 0.08, -0.43, 2.985, 0.48, [0.04,  0.10,  0.10]],
        [0.09, 0.14, 0.08,  0.43, 2.985, 0.48, [0.04, -0.10, -0.10]],
    ]);
    addSpec(group, opts, palette.topCol, [0.18, 0.11, 0.10, -0.04, 3.02, 0.51, [0.10, 0, -0.08]]);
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
        const safe = resolveNonCoplanar([sz, h, d, x, y, z], planes, slot.dir);
        addSpec(group, opts, slot.col, safe);
    }
}

/**
 * Hooded: layered cloth cowl (`colors.hood || colors.accent || base`), dark inner rim, angled brow peak, peeking fringe.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {VoxelHairColors|undefined} colors
 */
export function addHoodedHair(group, opts, colors) {
    const { ctx, tier, palette } = opts;
    const hoodCol = colors?.hood || colors?.accent || palette.base;
    const hoodLight = ctx.lighten(hoodCol, 0.07);
    const hoodDark = ctx.darken(hoodCol, 0.12);

    addBoxes(group, opts, hoodCol, [
        [1.16, 0.20, 1.12,  0,    3.23, -0.03],
        [0.18, 1.04, 0.88, -0.56, 2.65, -0.08],
        [0.18, 1.04, 0.88,  0.56, 2.65, -0.08],
    ]);
    addBoxes(group, opts, hoodDark, [
        [0.96, 1.06, 0.16, 0, 2.65, -0.55],
        [1.14, 0.08, 0.86, 0, 2.14, -0.06],
    ]);
    if (tier === 'minimum') {
        _addHoodFringe(group, opts, false, hoodDark);
        return;
    }

    addBoxes(group, opts, hoodLight, [[0.96, 0.12, 0.94, 0, 3.35, -0.06]]);
    addSpecList(group, opts, hoodCol, [
        [0.34, 0.13, 0.18, -0.32, 3.14, 0.50, [0.16,  0.08,  0.14]],
        [0.34, 0.13, 0.18,  0.32, 3.14, 0.50, [0.16, -0.08, -0.14]],
    ]);
    addSpec(group, opts, hoodLight, [0.42, 0.14, 0.22, 0, 3.16, 0.54, [0.22, 0, 0]]);
    addSpec(group, opts, hoodDark, [0.66, 0.22, 0.26, 0, 3.22, -0.60, [-0.28, 0, 0]]);
    _addHoodFringe(group, opts, true, hoodDark);
    if (tier === 'high') {
        _addHoodedHighRelief(group, opts, { hoodCol, hoodLight, hoodDark });
    }
}
