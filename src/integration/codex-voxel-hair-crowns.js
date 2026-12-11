/**
 * @module codex-voxel-hair-crowns
 * Hair crown caps shared by the style builders: rounded dome (base, crest,
 * sides and nape), fade crown, mohawk crown, messy minimum crown and the
 * per-style crown picker.
 */

import { addBoxes, resolveNonCoplanar } from './codex-voxel-hair-kit.js';

/** @typedef {import('./codex-voxel-hair-kit.js').VoxelBoxSpec} VoxelBoxSpec */
/** @typedef {import('./codex-voxel-hair-kit.js').VoxelGroup} VoxelGroup */
/** @typedef {import('./codex-voxel-hair-kit.js').HairBuildOpts} HairBuildOpts */

// ─── Crown domes (minimum vs medium/high) ────────────────────────────────────

/**
 * Classic low-poly Minecraft-style crown cap, back band, and temple/sideburn blocks.
 * Clears head faces and ears (`x: ±0.53, y: 2.52..2.72, z: -0.10..0.10`) with zero coplanar seams.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMinimumCrownDome(group, opts) {
    const { palette } = opts;
    addBoxes(group, opts, palette.topCol, [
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
    addBoxes(group, opts, palette.midCol, midSpecs);
    addBoxes(group, opts, palette.napeCol, napeSpecs);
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
    addBoxes(group, opts, palette.midCol, midSpecs);
    addBoxes(group, opts, palette.topCol, topSpecs);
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
    addBoxes(group, opts, palette.topCol, specs);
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
    addBoxes(group, opts, palette.midCol, midSpecs);
    addBoxes(group, opts, palette.napeCol, napeSpecs);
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
    const baseCap = resolveNonCoplanar(
        [0.92, 0.06, 0.94, 0, 3.182, -0.01],
        opts.planes,
        { dx: 1, dy: 1, dz: 1 }
    );
    addBoxes(group, opts, palette.midCol, [baseCap]);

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
    addBoxes(group, opts, palette.napeCol, fadeSpecs);
}

/**
 * Minimal center scalp & nape strip for `mohawk`, leaving sides/temples completely bare.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMohawkCrown(group, opts) {
    const { palette } = opts;
    const topStrip = resolveNonCoplanar(
        [0.24, 0.055, 0.96, 0, 3.18, -0.01],
        opts.planes,
        { dx: 1, dy: 1, dz: 1 }
    );
    const napeMid = resolveNonCoplanar(
        [0.20, 0.32, 0.10, 0, 2.94, -0.516],
        opts.planes,
        { dx: 1, dy: 1, dz: -1 }
    );
    const napeLow = resolveNonCoplanar(
        [0.16, 0.28, 0.09, 0, 2.62, -0.513],
        opts.planes,
        { dx: 1, dy: 1, dz: -1 }
    );
    addBoxes(group, opts, palette.midCol, [topStrip, napeMid]);
    addBoxes(group, opts, palette.napeCol, [napeLow]);
}

/**
 * Compact stepped scalp base for `minimum` tier `messy` hair (avoids flat brick cap).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addMessyMinimumCrown(group, opts) {
    const { palette } = opts;
    addBoxes(group, opts, palette.topCol, [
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
    addBoxes(group, opts, palette.midCol, midSpecs);
    addBoxes(group, opts, palette.napeCol, [
        [0.78, 0.22, 0.11, 0, 2.72, -0.515],
    ]);
}

/**
 * Select the appropriate crown/scalp foundation for the canonical hairstyle and tier.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {string} style
 */
export function addCrownForStyle(group, opts, style) {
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
