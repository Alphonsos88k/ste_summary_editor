/**
 * @module codex-voxel-hair-relief
 * High-tier minimalist low-poly hair accent locks: places 3-4 bold, clean
 * lock blocks per style instead of micro-confetti cubes.
 */

import { addSpec, resolveNonCoplanar } from './codex-voxel-hair-kit.js';

/** @typedef {import('./codex-voxel-hair-kit.js').VoxelGroup} VoxelGroup */
/** @typedef {import('./codex-voxel-hair-kit.js').NudgeDir} NudgeDir */
/** @typedef {import('./codex-voxel-hair-kit.js').HairPalette} HairPalette */
/** @typedef {import('./codex-voxel-hair-kit.js').HairBuildOpts} HairBuildOpts */

/** @typedef {{ dims: [number, number, number], pos: [number, number, number], rot?: [number, number, number], zone: 'crown'|'temple'|'rear'|'style' }} AccentLock */

/**
 * Determine outward/upward plane-nudge direction for a lock block.
 * @param {[number, number, number]} pos
 * @returns {NudgeDir}
 */
function _getNudgeDir(pos) {
    return {
        dx: pos[0] >= 0 ? 0.0023 : -0.0023,
        dy: 0.0023,
        dz: pos[2] >= 0 ? 0.0023 : -0.0023,
    };
}

/**
 * Pick 3-tone directional shade for a bold low-poly lock.
 * @param {AccentLock['zone']} zone
 * @param {HairPalette} palette
 * @returns {string}
 */
function _pickLockColor(zone, palette) {
    if (zone === 'crown') return palette.topCol;
    if (zone === 'rear') return palette.napeCol;
    return palette.midCol;
}

/** @type {AccentLock[]} */
const _BASE_LOCKS = [
    { dims: [0.24, 0.11, 0.24], pos: [-0.24, 3.37,  0.16], rot: [0.08,  0.14,  0.06], zone: 'crown' },
    { dims: [0.22, 0.11, 0.22], pos: [ 0.22, 3.38, -0.06], rot: [-0.06, -0.12, -0.06], zone: 'crown' },
    { dims: [0.20, 0.13, 0.22], pos: [-0.52, 3.06,  0.12], zone: 'temple' },
];

/**
 * Return 3-4 style-appropriate bold low-poly accent locks.
 * @param {string} style
 * @returns {AccentLock[]}
 */
function _getAccentLocks(style) {
    if (style === 'bun') {
        return [
            _BASE_LOCKS[0],
            { dims: [0.24, 0.13, 0.20], pos: [-0.12, 3.39, -0.58], zone: 'style' },
            { dims: [0.22, 0.12, 0.20], pos: [ 0.14, 3.35, -0.62], zone: 'crown' },
        ];
    }
    if (style === 'ponytail') {
        return [
            _BASE_LOCKS[0],
            _BASE_LOCKS[1],
            { dims: [0.20, 0.26, 0.18], pos: [0.02, 2.38, -0.71], rot: [0.18, 0, 0], zone: 'style' },
        ];
    }
    if (style === 'long' || style === 'flowing') {
        return [
            _BASE_LOCKS[0],
            _BASE_LOCKS[1],
            { dims: [0.24, 0.26, 0.18], pos: [-0.34, 2.40, -0.66], zone: 'style' },
            { dims: [0.24, 0.24, 0.18], pos: [ 0.34, 1.94, -0.73], zone: 'rear' },
        ];
    }
    return [
        ..._BASE_LOCKS,
        { dims: [0.22, 0.12, 0.20], pos: [0.52, 3.05, 0.10], zone: 'temple' },
    ];
}

/**
 * High-tier bold low-poly lock accents (3-4 clean geometric blocks per head).
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {string} style
 */
export function addHighMicroVoxelRelief(group, opts, style) {
    const { palette, planes } = opts;
    for (const lock of _getAccentLocks(style)) {
        const [w, h, d] = lock.dims;
        const [x, y, z] = lock.pos;
        const col = _pickLockColor(lock.zone, palette);
        if (lock.rot) {
            addSpec(group, opts, col, [w, h, d, x, y, z, lock.rot]);
        } else {
            const safe = resolveNonCoplanar([w, h, d, x, y, z], planes, _getNudgeDir(lock.pos));
            addSpec(group, opts, col, safe);
        }
    }
}
