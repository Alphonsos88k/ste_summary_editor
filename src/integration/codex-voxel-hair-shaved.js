/**
 * @module codex-voxel-hair-shaved
 * Shaved-side hairstyles: `mohawk` (a continuous ridge rooted on the scalp
 * from brow to nape over stubble-shaved sides) and `fade` (tight two-step
 * skin fade on the sides/back under a taller textured top). Both build every
 * tier themselves and route all axis-aligned boxes through the plane tracker
 * so no face is coplanar with the head or another hair box.
 */

import { addSafeBoxes, addSpec, addSpecList } from './codex-voxel-hair-kit.js';

/** @typedef {import('./codex-voxel-hair-kit.js').VoxelBoxSpec} VoxelBoxSpec */
/** @typedef {import('./codex-voxel-hair-kit.js').VoxelGroup} VoxelGroup */
/** @typedef {import('./codex-voxel-hair-kit.js').HairBuildOpts} HairBuildOpts */

// Head cube in hair space: x/z ±0.5, y 2.15..3.15 (top).
const HEAD_TOP = 3.15;

/**
 * Stubble tone: skin tinted by the hair colour (`amt` = how much hair shows).
 * @param {HairBuildOpts} opts
 * @param {number} amt
 * @returns {string}
 */
function _stubble(opts, amt) {
    const skin = opts.skin || '#e0a878';
    return opts.ctx.mixColor(skin, opts.palette.napeCol, amt);
}

/**
 * Thin shells hugging the sides and back of the skull between `y0` and `y1`.
 * They cover the painted hair band of the base head so shaved sides read as
 * skin + stubble instead of a solid hair block.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {{ y0: number, y1: number, t: number, color: string, frontZ?: number }} band
 */
function _addSkullShell(group, opts, band) {
    const { y0, y1, t, color } = band;
    const frontZ = band.frontZ ?? 0.44;
    const h = y1 - y0;
    const cy = (y0 + y1) * 0.5;
    const off = 0.5 + 0.003 + t * 0.5;
    const sideD = frontZ + 0.5 + t;
    /** @type {VoxelBoxSpec[]} */
    const specs = [
        [t, h, sideD, -off, cy, frontZ - sideD * 0.5],
        [t, h, sideD,  off, cy, frontZ - sideD * 0.5],
        [1.0 + t * 1.6, h, t, 0, cy, -off],
    ];
    addSafeBoxes(group, opts, color, specs, { dx: 1, dy: 1, dz: -1 });
}

/**
 * Stubble caps on the scalp top either side of the mohawk ridge.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {number} ridgeHalf
 */
function _addScalpStubble(group, opts, ridgeHalf) {
    const w = 0.5 - ridgeHalf + 0.02;
    const cx = ridgeHalf + w * 0.5 - 0.01;
    addSafeBoxes(group, opts, _stubble(opts, 0.42), [
        [w, 0.022, 1.02, -cx, HEAD_TOP + 0.013, -0.005],
        [w, 0.022, 1.02,  cx, HEAD_TOP + 0.013, -0.005],
    ], { dx: 1, dy: 1, dz: 1 });
}

/**
 * Stubble over the painted hairline on the forehead, either side of the ridge
 * (the base head paints a hair band there that would read as a flat cap).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {number} ridgeHalf
 */
function _addForeheadStubble(group, opts, ridgeHalf) {
    const w = 0.5 - ridgeHalf + 0.012;
    const cx = ridgeHalf + w * 0.5 - 0.006;
    addSafeBoxes(group, opts, _stubble(opts, 0.30), [
        [w, 0.21, 0.02, -cx, 3.05, 0.5115],
        [w, 0.21, 0.02,  cx, 3.05, 0.5115],
    ], { dx: 1, dy: 1, dz: 1 });
    addSafeBoxes(group, opts, opts.palette.napeCol, [
        [ridgeHalf * 2 - 0.02, 0.18, 0.03, 0, 3.065, 0.514],
    ], { dx: 1, dy: 1, dz: 1 });
}

// ─── Mohawk ──────────────────────────────────────────────────────────────────

/**
 * Sculpted 3-wedge low-poly mohawk ridge brow -> crown.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {number} ridgeW
 */
function _addMohawkRidge(group, opts, ridgeW) {
    const { palette, tier } = opts;
    addSpec(group, opts, palette.midCol, [ridgeW, 0.24, 0.32, 0, 3.26, 0.30, [0.18, 0, 0]]);
    addSafeBoxes(group, opts, palette.midCol, [
        [ridgeW, 0.34, 0.44, 0, 3.31, -0.02],
    ], { dx: 1, dy: 1, dz: -1 });
    addSpec(group, opts, palette.napeCol, [ridgeW * 0.92, 0.26, 0.32, 0, 3.25, -0.34, [-0.22, 0, 0]]);
    if (tier !== 'minimum') {
        addSafeBoxes(group, opts, palette.topCol, [
            [ridgeW * 0.68, 0.14, 0.36, 0, 3.49, -0.01],
        ], { dx: 1, dy: 1, dz: -1 });
    }
}

/**
 * Clean nape tail block for the mohawk.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {number} ridgeW
 */
function _addMohawkTail(group, opts, ridgeW) {
    addSafeBoxes(group, opts, opts.palette.napeCol, [
        [ridgeW * 0.86, 0.44, 0.15, 0, 2.84, -0.54],
    ], { dx: 1, dy: -1, dz: -1 });
}

/**
 * Mohawk: stubble-shaved sides, a continuous rooted ridge brow → crown, and a
 * tail down the nape. Scales with the head (hair wrap carries headW/headH).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
export function addMohawkHair(group, opts) {
    const ridgeW = opts.tier === 'minimum' ? 0.26 : 0.24;
    _addSkullShell(group, opts, { y0: 2.86, y1: HEAD_TOP + 0.004, t: 0.022, color: _stubble(opts, 0.38) });
    _addScalpStubble(group, opts, ridgeW * 0.5);
    _addForeheadStubble(group, opts, ridgeW * 0.5);
    _addMohawkRidge(group, opts, ridgeW);
    _addMohawkTail(group, opts, ridgeW);
}

// ─── Fade ────────────────────────────────────────────────────────────────────

/**
 * Two-step skin fade on the sides and back: skin-tinted low band, darker
 * tight upper band (each a thin layer close to the skull).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addFadeSides(group, opts) {
    _addSkullShell(group, opts, { y0: 2.78, y1: 2.95, t: 0.016, color: _stubble(opts, 0.22) });
    _addSkullShell(group, opts, { y0: 2.94, y1: HEAD_TOP + 0.02, t: 0.034, color: _stubble(opts, 0.58) });
    if (opts.tier === 'minimum') return;
    // Crisp sideburn notch in front of the ears
    const { palette } = opts;
    addSafeBoxes(group, opts, palette.napeCol, [
        [0.05, 0.20, 0.10, -0.53, 2.88, 0.36],
        [0.05, 0.20, 0.10,  0.53, 2.88, 0.36],
    ], { dx: 1, dy: 1, dz: 1 });
}

/**
 * Sculpted low-poly fade top: bold base pad + raised swept quiff block, plus
 * 2 angled quiff brow locks on medium/high tiers.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addFadeTop(group, opts) {
    const { palette, rnd, tier } = opts;
    addSafeBoxes(group, opts, palette.midCol, [
        [0.94, 0.18, 0.92, 0, 3.20, -0.02],
    ], { dx: 1, dy: 1, dz: 1 });
    addSpec(group, opts, palette.topCol, [0.88, 0.22, 0.46, 0, 3.26, 0.24, [0.10, 0, 0]]);
    if (tier === 'minimum') return;
    const sweep = rnd() > 0.5 ? 1 : -1;
    addSpecList(group, opts, palette.topCol, [
        [0.58, 0.14, 0.34, -0.06 * sweep, HEAD_TOP + 0.22, 0.22, [0.14,  0.08 * sweep, -0.08 * sweep]],
        [0.34, 0.12, 0.26,  0.12 * sweep, HEAD_TOP + 0.28, 0.28, [0.22, -0.08 * sweep,  0.10 * sweep]],
    ]);
}

/**
 * Fade: tight short sides/back (skin-tinted low band, darker upper band) with a
 * distinctly taller textured top.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
export function addFadeHair(group, opts) {
    _addFadeSides(group, opts);
    _addFadeTop(group, opts);
}
