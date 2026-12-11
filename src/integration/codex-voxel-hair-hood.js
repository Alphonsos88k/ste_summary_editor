/**
 * @module codex-voxel-hair-hood
 * Hooded "hair" style: a fabric shell over the head (crown layers + droopy
 * back point), a framed face opening with shadowed lining, a little hair
 * fringe, and a capelet that drapes the hood down onto the shoulders.
 * Colour comes from `colors.hood` (fallback accent, then hair).
 */

import { addSafeBoxes, addSpec, addSpecList } from './codex-voxel-hair-kit.js';
import { rig } from './codex-voxel-runtime.js';

/** @typedef {import('./codex-voxel-hair-kit.js').VoxelBoxSpec} VoxelBoxSpec */
/** @typedef {import('./codex-voxel-hair-kit.js').VoxelGroup} VoxelGroup */
/** @typedef {import('./codex-voxel-hair-kit.js').VoxelHairColors} VoxelHairColors */
/** @typedef {import('./codex-voxel-hair-kit.js').HairBuildOpts} HairBuildOpts */
/** @typedef {{ base: string, light: string, dark: string, shadow: string }} HoodColors */

const OUT = { dx: 1, dy: 1, dz: 1 };

/**
 * Perceived luminance (0..1) of a #rrggbb colour.
 * @param {string} hex
 * @returns {number}
 */
function _luma(hex) {
    const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16);
    if (Number.isNaN(n)) return 0.5;
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/**
 * Hood fabric palette. Near-black hoods are lifted a touch so folds still read.
 * @param {HairBuildOpts} opts
 * @param {VoxelHairColors|undefined} colors
 * @returns {HoodColors}
 */
function _hoodColors(opts, colors) {
    const { ctx, palette } = opts;
    let base = colors?.hood || colors?.accent || palette.base;
    if (_luma(base) < 0.14) base = ctx.mixColor(base, '#5a5068', 0.42);
    return {
        base,
        light: ctx.lighten(base, 0.10),
        dark: ctx.darken(base, 0.14),
        shadow: ctx.darken(base, 0.40),
    };
}

/**
 * Main shell: top cap, sides and back panel enclosing the head.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {HoodColors} hc
 */
function _addHoodShell(group, opts, hc) {
    addSafeBoxes(group, opts, hc.light, [[1.22, 0.16, 1.18, 0, 3.235, -0.05]], OUT);
    addSafeBoxes(group, opts, hc.base, [
        [0.12, 1.10, 1.14, -0.565, 2.62, -0.06],
        [0.12, 1.10, 1.14,  0.565, 2.62, -0.06],
    ], OUT);
    addSafeBoxes(group, opts, hc.dark, [[1.22, 1.16, 0.13, 0, 2.60, -0.575]], { dx: 1, dy: 1, dz: -1 });
    // Bell flare: the hood widens where it falls onto the shoulders
    addSafeBoxes(group, opts, hc.dark, [
        [0.12, 0.34, 1.00, -0.625, 2.26, -0.08],
        [0.12, 0.34, 1.00,  0.625, 2.26, -0.08],
    ], OUT);
    if (opts.tier === 'minimum') return;
    // Clean angled crown ridge + single droopy back point (no pancake stack)
    addSpec(group, opts, hc.light, [0.88, 0.14, 0.96, 0, 3.31, -0.08, [-0.08, 0, 0]]);
    addSpec(group, opts, hc.base,  [0.38, 0.22, 0.34, 0, 3.24, -0.66, [-0.48, 0, 0]]);
}

/**
 * Face opening: thick brow + side rims standing proud of the face, with a
 * dark lining strip just inside so the opening reads as depth.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {HoodColors} hc
 */
function _addFaceOpening(group, opts, hc) {
    addSafeBoxes(group, opts, hc.base, [
        [1.18, 0.15, 0.13, 0, 3.10, 0.545],
        [0.12, 0.98, 0.13, -0.55, 2.64, 0.545],
        [0.12, 0.98, 0.13,  0.55, 2.64, 0.545],
    ], OUT);
    addSafeBoxes(group, opts, hc.shadow, [
        [0.96, 0.05, 0.03, 0, 3.006, 0.512],
        [0.035, 0.86, 0.03, -0.476, 2.62, 0.512],
        [0.035, 0.86, 0.03,  0.476, 2.62, 0.512],
    ], OUT);
    if (opts.tier === 'minimum') return;
    // Peak: the brow rim lips forward over the face
    addSpec(group, opts, hc.light, [1.00, 0.08, 0.14, 0, 3.17, 0.60, [0.30, 0, 0]]);
    // Fabric gathering under the chin where the hood meets the capelet
    addSafeBoxes(group, opts, hc.dark, [
        [0.20, 0.18, 0.30, -0.42, 2.16, 0.32],
        [0.20, 0.18, 0.30,  0.42, 2.16, 0.32],
    ], OUT);
}

/**
 * Capelet draping the hood down onto the shoulders (front, back, sides).
 * Sized off the live body scale; x is divided by headW because the hair wrap
 * is scaled by the head width.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {HoodColors} hc
 */
function _addCapelet(group, opts, hc) {
    const bs = rig.bodyScale;
    const headW = bs.headW ?? 1;
    const shoulderBx = (bs.bx ?? 1) * (bs.shoulderScale ?? 1);
    const bz = bs.bz ?? 0.62;
    const shell = bs.hasShell ? 0.06 : 0;
    const mw = (shoulderBx * 0.88) / headW;
    const fz = bz * 0.5 + 0.07 + shell;
    addSafeBoxes(group, opts, hc.base, [
        [mw, 0.22, 0.10, 0, 2.03, fz],
        [0.16, 0.26, bz + 0.22 + shell * 2, -mw * 0.5, 2.02, 0],
        [0.16, 0.26, bz + 0.22 + shell * 2,  mw * 0.5, 2.02, 0],
    ], OUT);
    addSafeBoxes(group, opts, hc.dark, [[mw + 0.06, 0.40, 0.11, 0, 1.93, -fz]], { dx: 1, dy: 1, dz: -1 });
    if (opts.tier === 'minimum') return;
    // Pointed hems front and back
    addSpec(group, opts, hc.base, [0.22, 0.22, 0.08, 0, 1.90, fz + 0.012, [0, 0, Math.PI / 4]]);
    addSpec(group, opts, hc.dark, [0.30, 0.30, 0.09, 0, 1.72, -fz - 0.012, [0, 0, Math.PI / 4]]);
}

/**
 * A little hair fringe peeking out under the brow rim.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addHoodFringe(group, opts) {
    const { palette, tier } = opts;
    if (tier === 'minimum') {
        addSpecList(group, opts, palette.midCol, [
            [0.24, 0.10, 0.06, -0.20, 2.975, 0.515],
            [0.22, 0.10, 0.06,  0.19, 2.975, 0.517],
        ], false);
        return;
    }
    addSpecList(group, opts, palette.midCol, [
        [0.22, 0.13, 0.07, -0.25, 2.97, 0.518, [0.10,  0.06, -0.16]],
        [0.18, 0.12, 0.07,  0.21, 2.975, 0.518, [0.10, -0.06,  0.14]],
    ], false);
    addSpec(group, opts, palette.topCol, [0.16, 0.11, 0.07, -0.03, 2.985, 0.522, [0.12, 0, -0.08]], false);
}

/**
 * High tier: vertical cloth folds on the sides and back + a crown seam.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {HoodColors} hc
 */
function _addHoodFolds(group, opts, hc) {
    addSafeBoxes(group, opts, hc.dark, [
        [0.035, 0.68, 0.11, -0.635, 2.58, -0.18],
        [0.035, 0.68, 0.11,  0.635, 2.58, -0.18],
    ], OUT);
    addSafeBoxes(group, opts, hc.light, [[0.07, 0.72, 0.035, 0, 2.54, -0.65]], { dx: 1, dy: 1, dz: -1 });
}

/**
 * Hooded: fabric shell, framed face opening, capelet and fringe; folds at high tier.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {VoxelHairColors|undefined} colors
 */
export function addHoodedHair(group, opts, colors) {
    const hc = _hoodColors(opts, colors);
    _addHoodShell(group, opts, hc);
    _addFaceOpening(group, opts, hc);
    _addCapelet(group, opts, hc);
    _addHoodFringe(group, opts);
    if (opts.tier === 'high') _addHoodFolds(group, opts, hc);
}
