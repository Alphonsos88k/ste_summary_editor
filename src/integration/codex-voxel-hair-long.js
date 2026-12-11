/**
 * @module codex-voxel-hair-long
 * Long and tied hair style builders: curly/wavy, long/flowing, ponytail, bun
 * and braids.
 */

import { addBoxes, addSpec, addSpecList, resolveNonCoplanar } from './codex-voxel-hair-kit.js';

/** @typedef {import('./codex-voxel-hair-kit.js').VoxelRot} VoxelRot */
/** @typedef {import('./codex-voxel-hair-kit.js').VoxelBoxSpec} VoxelBoxSpec */
/** @typedef {import('./codex-voxel-hair-kit.js').VoxelGroup} VoxelGroup */
/** @typedef {import('./codex-voxel-hair-kit.js').HairBuildOpts} HairBuildOpts */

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
        addSpec(group, opts, color, [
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
    addBoxes(group, opts, palette.topCol, [
        [0.42, 0.14, 0.42, -0.22, 3.36,  0.08],
        [0.42, 0.14, 0.42,  0.23, 3.38, -0.09],
    ]);
    addSpecList(group, opts, palette.midCol, [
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
    addBoxes(group, opts, palette.midCol, sideSpecs);
    addBoxes(group, opts, palette.napeCol, napeSpecs);
}

/**
 * Curly / wavy hair: dense clusters of rotated curl cubes (0.16-0.22).
 * Front curl anchors sit at `y >= 3.05` so rotated cubes never dip below `2.90`.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {boolean} wavy
 */
export function addCurlyHair(group, opts, wavy) {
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
        addSpec(group, opts, palette.midCol, [w, strandH, d, x, strandY, zMid, [rx, 0, rz]]);
        addSpec(group, opts, palette.napeCol, [w - 0.024, strandH * 0.84, d * 0.72, x, strandY - 0.012, zNape, [rx, 0, rz]]);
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
    addSpecList(group, opts, palette.midCol, [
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
    addBoxes(group, opts, palette.midCol, midSpecs);
    addBoxes(group, opts, palette.napeCol, napeSpecs);
}

/**
 * Long / flowing hair: parted swept bangs, front chest locks, outer-shoulder flares,
 * and deep 4-tier wide back waterfall (`y = 1.15..3.05`) unmistakable from front 3/4 view.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {boolean} flowing
 */
export function addLongHair(group, opts, flowing) {
    if (opts.tier === 'minimum') {
        _addMinimumLongHair(group, opts, flowing);
        return;
    }
    const { palette } = opts;
    const rxBoost = flowing ? 0.03 : 0;
    const taper = flowing ? 0.042 : 0.028;
    const spread = flowing ? 0.185 : 0.172;
    addSpecList(group, opts, palette.midCol, [
        [0.24, 0.14, 0.13, -0.28, 3.03,  0.49, [0.06,  0.10,  0.16]],
        [0.24, 0.14, 0.13,  0.28, 3.03,  0.49, [0.06, -0.10, -0.16]],
        [0.14, 0.13, 0.11, -0.40, 2.985, 0.47, [0.04,  0.14,  0.10]],
        [0.14, 0.13, 0.11,  0.40, 2.985, 0.47, [0.04, -0.14, -0.10]],
    ]);
    for (const s of [-1, 1]) {
        const sideFlare = flowing ? -s * 0.07 : -s * 0.035;
        const wingFlare = flowing ? -s * 0.12 : -s * 0.08;
        addSpec(group, opts, palette.midCol,  [0.155, 0.48, 0.18, s * 0.545, 2.68,  0.22, [0.04, 0, sideFlare]]);
        addSpec(group, opts, palette.midCol,  [0.15,  0.34, 0.17, s * 0.555, 2.30,  0.29, [0.06, 0, sideFlare]]);
        addSpec(group, opts, palette.midCol,  [0.14,  0.34, 0.12, s * 0.45,  1.99,  0.515, [0.04, 0, sideFlare]]);
        addSpec(group, opts, palette.napeCol, [0.125, 0.30, 0.115, s * 0.44, 1.71,  0.515, [0.04, 0, sideFlare * 0.6]]);
        addSpec(group, opts, palette.midCol,  [0.17,  0.56, 0.15, s * 0.63,  2.38, -0.56,  [0.05, 0, wingFlare]]);
        addSpec(group, opts, palette.napeCol, [0.18,  0.58, 0.15, s * 0.69,  1.84, -0.59,  [0.06, 0, wingFlare]]);
        addSpec(group, opts, palette.napeCol, [0.12,  0.34, 0.14, s * 0.515, 2.32,  0.04, [0.03, 0, 0]]);
    }
    _addLongBackTier(group, opts, { y: 2.74, h: 0.54, z: -0.585, rx: 0.06 + rxBoost, taper: 0.015, w: 0.212, d: 0.142, spread });
    _addLongBackTier(group, opts, { y: 2.24, h: 0.56, z: -0.635, rx: 0.09 + rxBoost, taper: 0.022, w: 0.216, d: 0.140, spread: spread + 0.008 });
    _addLongBackTier(group, opts, { y: 1.74, h: 0.54, z: -0.695, rx: 0.11 + rxBoost, taper: 0.030, w: 0.214, d: 0.136, spread: spread + 0.014 });
    _addLongBackTier(group, opts, { y: 1.40, h: 0.36, z: -0.755, rx: 0.14 + rxBoost, taper,        w: 0.204, d: 0.130, spread });
}

/**
 * Streamlined ponytail silhouette for `minimum` tier.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMinimumPonytailHair(group, opts) {
    const { palette } = opts;
    addSpecList(group, opts, palette.midCol, [
        [0.24, 0.12, 0.12, -0.24, 3.05, 0.492],
        [0.24, 0.12, 0.12,  0.24, 3.05, 0.498],
    ], false);
    addBoxes(group, opts, palette.accent, [
        [0.28, 0.12, 0.15, 0, 2.75, -0.545],
    ]);
    addSpec(group, opts, palette.midCol, [0.24, 0.86, 0.18, 0, 2.26, -0.66, [0.18, 0, 0]]);
}

/**
 * Ponytail: pulled-back bangs, accent hair-tie at (0, 2.75, -0.545), 3-segment tail.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
export function addPonytailHair(group, opts) {
    if (opts.tier === 'minimum') {
        _addMinimumPonytailHair(group, opts);
        return;
    }
    const { palette, rnd } = opts;
    const sway = (rnd() - 0.5) * 0.025;
    addSpecList(group, opts, palette.midCol, [
        [0.22, 0.13, 0.12, -0.26, 3.04, 0.49, [0.05,  0.10,  0.16]],
        [0.22, 0.13, 0.12,  0.26, 3.04, 0.49, [0.05, -0.10, -0.16]],
    ]);
    addBoxes(group, opts, palette.midCol, [
        [0.20, 0.18, 0.12, 0, 2.80, -0.52],
    ]);
    addBoxes(group, opts, palette.accent, [
        [0.28, 0.12, 0.15, 0, 2.75, -0.545],
    ]);
    addSpecList(group, opts, palette.midCol, [
        [0.24, 0.44, 0.18, sway * 0.5, 2.52, -0.635, [0.18, 0, sway * 1.4]],
        [0.22, 0.46, 0.18, sway,       2.12, -0.71,  [0.22, 0, sway * 2.0]],
    ]);
    addSpec(group, opts, palette.napeCol, [0.16, 0.36, 0.14, sway * 1.3, 1.74, -0.79, [0.26, 0, sway * 2.2]]);
}

/**
 * Streamlined bun silhouette for `minimum` tier.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMinimumBunHair(group, opts) {
    const { palette } = opts;
    addSpecList(group, opts, palette.midCol, [
        [0.18, 0.12, 0.10, -0.28, 3.04, 0.492],
        [0.18, 0.12, 0.10,  0.28, 3.04, 0.498],
    ], false);
    addBoxes(group, opts, palette.midCol, [
        [0.42, 0.34, 0.34, 0, 3.30, -0.52],
    ]);
    addSpec(group, opts, palette.accent, [0.45, 0.08, 0.24, 0, 3.174, -0.46, [-0.35, 0, 0]]);
}

/**
 * Bun: soft front wisps plus sculpted 2-tier upper-back bun with accent tie band.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
export function addBunHair(group, opts) {
    if (opts.tier === 'minimum') {
        _addMinimumBunHair(group, opts);
        return;
    }
    const { palette, rnd } = opts;
    const jx = (rnd() - 0.5) * 0.02;
    const jy = (rnd() - 0.5) * 0.015;
    addSpecList(group, opts, palette.midCol, [
        [0.15, 0.14, 0.10, -0.32, 3.02,  0.49, [0.06,  0.12,  0.22]],
        [0.15, 0.14, 0.10,  0.32, 3.02,  0.49, [0.06, -0.12, -0.22]],
        [0.10, 0.14, 0.10, -0.43, 2.985, 0.47, [0.04,  0.14,  0.12]],
        [0.10, 0.14, 0.10,  0.43, 2.985, 0.47, [0.04, -0.14, -0.12]],
    ]);
    const bunMain = resolveNonCoplanar([0.42, 0.34, 0.34, jx * 0.5, 3.30 + jy * 0.5, -0.52], opts.planes, { dx: 1, dy: 1, dz: -1 });
    const bunTop = resolveNonCoplanar([0.30, 0.24, 0.24, jx, 3.45 + jy, -0.53], opts.planes, { dx: 1, dy: 1, dz: -1 });
    const bunBase = resolveNonCoplanar([0.32, 0.14, 0.22, 0, 3.14, -0.55], opts.planes, { dx: 1, dy: 1, dz: -1 });
    addBoxes(group, opts, palette.midCol, [bunMain]);
    addBoxes(group, opts, palette.topCol, [bunTop]);
    addBoxes(group, opts, palette.napeCol, [bunBase]);
    addSpec(group, opts, palette.accent, [0.45, 0.08, 0.24, 0, 3.174, -0.46, [-0.35, 0, 0]]);
}

/**
 * Streamlined braids silhouette for `minimum` tier (chest clearance `z >= 0.49`).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMinimumBraidsHair(group, opts) {
    const { palette } = opts;
    addSpecList(group, opts, palette.midCol, [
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
    addSpecList(group, opts, palette.midCol, sideBraids);
    addBoxes(group, opts, palette.accent, ties);
}

/**
 * Braids: parted bangs plus twin stepped braided tails routed forward onto the chest.
 * Clears head, ears, arms (`slim..stocky`), and `stocky` torso front (`z = +0.341`).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
export function addBraidsHair(group, opts) {
    if (opts.tier === 'minimum') {
        _addMinimumBraidsHair(group, opts);
        return;
    }
    const { palette, rnd } = opts;
    const jrot = (rnd() - 0.5) * 0.04;
    addSpecList(group, opts, palette.midCol, [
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
    addSpecList(group, opts, palette.midCol, midLinks);
    addSpecList(group, opts, palette.napeCol, napeLinks);
    addBoxes(group, opts, palette.accent, ties);
}
