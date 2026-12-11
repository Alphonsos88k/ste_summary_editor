/**
 * @module codex-voxel-hair-crowns
 * Hair crown caps shared by the style builders: rounded dome (base, crest,
 * sides and nape), messy minimum crown and the per-style crown picker.
 * (Mohawk and fade build their own scalp in codex-voxel-hair-shaved.js.)
 */

import { addBoxes, addSafeBoxes } from './codex-voxel-hair-kit.js';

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
 * Minimalist low-poly crown base: 1 main crown cap + 1 clean inner top cap.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addDomeBase(group, opts, messy = false) {
    const { palette } = opts;
    addSafeBoxes(group, opts, palette.midCol, [
        [1.04, 0.13, 1.04, 0, 3.195, 0],
    ], { dx: 1, dy: 1, dz: 1 });
    if (messy) return;
    addSafeBoxes(group, opts, palette.topCol, [
        [0.88, 0.11, 0.88, 0, 3.285, 0.01],
    ], { dx: 1, dy: 1, dz: 1 });
}

/**
 * Minimalist sculpted top crest (`topCol`).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 */
function _addDomeCrest(group, opts) {
    addSafeBoxes(group, opts, opts.palette.topCol, [
        [0.68, 0.10, 0.72, 0, 3.36, -0.02],
    ], { dx: 1, dy: 1, dz: 1 });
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
    if (style === 'messy') {
        if (opts.tier === 'minimum') {
            _addMessyMinimumCrown(group, opts);
        } else {
            _addDomeBase(group, opts, true);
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
