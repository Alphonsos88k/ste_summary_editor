/**
 * @module codex-voxel-hair-relief
 * High-tier micro-voxel hair relief: per-style relief slot tables (crown,
 * front, temple, mohawk, fade, rear) and the seeded relief scatter.
 */

import { addSpec, resolveNonCoplanar } from './codex-voxel-hair-kit.js';

/** @typedef {import('./codex-voxel-hair-kit.js').VoxelGroup} VoxelGroup */
/** @typedef {import('./codex-voxel-hair-kit.js').NudgeDir} NudgeDir */
/** @typedef {import('./codex-voxel-hair-kit.js').HairPalette} HairPalette */
/** @typedef {import('./codex-voxel-hair-kit.js').HairBuildOpts} HairBuildOpts */
/** @typedef {import('./codex-voxel-hair-kit.js').ReliefSlot} ReliefSlot */

// ─── High-tier micro-voxel hair relief ───────────────────────────────────────

/**
 * Determine outward/upward plane-nudge direction for a micro-voxel relief zone.
 * @param {ReliefSlot} slot
 * @returns {NudgeDir}
 */
function _getReliefNudgeDir(slot) {
    const [ax, , az] = slot.pos;
    const dx = ax >= 0 ? 0.0023 : -0.0023;
    const dz = az >= 0 ? 0.0023 : -0.0023;
    return { dx, dy: 0.0023, dz };
}

/**
 * Pick rich 3-tone directional shade for a micro-voxel relief slot without pale chalky dots.
 * @param {ReliefSlot['zone']} zone
 * @param {HairPalette} palette
 * @param {() => number} rnd
 * @returns {string}
 */
function _pickZoneColor(zone, palette, rnd) {
    const roll = rnd();
    if (zone === 'crown') {
        return roll < 0.58 ? palette.topCol : palette.midCol;
    }
    if (zone === 'front' || zone === 'temple') {
        return roll < 0.28 ? palette.topCol : palette.midCol;
    }
    return roll < 0.50 ? palette.midCol : palette.napeCol;
}

/** @type {ReliefSlot[]} */
const _CROWN_RELIEF_SLOTS = [
    { pos: [-0.28, 3.38,  0.24], zone: 'crown' },
    { pos: [-0.08, 3.45,  0.22], zone: 'crown' },
    { pos: [ 0.14, 3.44,  0.20], zone: 'crown' },
    { pos: [ 0.30, 3.37,  0.18], zone: 'crown' },
    { pos: [-0.24, 3.41, -0.06], zone: 'crown' },
    { pos: [ 0.04, 3.47, -0.04], zone: 'crown' },
    { pos: [ 0.27, 3.40, -0.09], zone: 'crown' },
    { pos: [-0.12, 3.42, -0.28], zone: 'crown' },
    { pos: [ 0.16, 3.41, -0.26], zone: 'crown' },
];

/** @type {ReliefSlot[]} */
const _FRONT_RELIEF_SLOTS = [
    { pos: [-0.36, 3.15, 0.51], zone: 'front' },
    { pos: [-0.20, 3.19, 0.53], zone: 'front' },
    { pos: [-0.04, 3.21, 0.54], zone: 'front' },
    { pos: [ 0.13, 3.20, 0.53], zone: 'front' },
    { pos: [ 0.28, 3.17, 0.52], zone: 'front' },
    { pos: [ 0.39, 3.14, 0.49], zone: 'front' },
];

/** @type {ReliefSlot[]} */
const _TEMPLE_RELIEF_SLOTS = [
    { pos: [-0.55, 3.12,  0.22], zone: 'temple' },
    { pos: [-0.57, 3.02,  0.04], zone: 'temple' },
    { pos: [-0.55, 2.89, -0.18], zone: 'temple' },
    { pos: [ 0.55, 3.12,  0.22], zone: 'temple' },
    { pos: [ 0.57, 3.02,  0.04], zone: 'temple' },
    { pos: [ 0.55, 2.89, -0.18], zone: 'temple' },
];

/** @type {ReliefSlot[]} */
const _MOHAWK_RELIEF_SLOTS = [
    { pos: [ 0.00, 3.44,  0.34], zone: 'crown' },
    { pos: [-0.04, 3.53,  0.14], zone: 'crown' },
    { pos: [ 0.03, 3.55, -0.04], zone: 'crown' },
    { pos: [-0.03, 3.50, -0.24], zone: 'crown' },
    { pos: [ 0.02, 3.31, -0.46], zone: 'rear' },
    { pos: [ 0.00, 2.96, -0.58], zone: 'rear' },
    { pos: [ 0.00, 2.66, -0.58], zone: 'style' },
];

/** @type {ReliefSlot[]} */
const _FADE_RELIEF_SLOTS = [
    { pos: [-0.26, 3.43,  0.28], zone: 'crown' },
    { pos: [ 0.02, 3.48,  0.24], zone: 'crown' },
    { pos: [ 0.26, 3.44,  0.22], zone: 'crown' },
    { pos: [-0.22, 3.46,  0.02], zone: 'crown' },
    { pos: [ 0.16, 3.49,  0.00], zone: 'crown' },
    { pos: [-0.18, 3.41, -0.22], zone: 'crown' },
    { pos: [ 0.18, 3.42, -0.24], zone: 'crown' },
    { pos: [-0.16, 3.40,  0.47], zone: 'front' },
    { pos: [ 0.16, 3.41,  0.48], zone: 'front' },
    { pos: [ 0.00, 3.16, -0.54], zone: 'rear' },
];

/**
 * Return rear/style-tailored relief slots so locks on `bun`/`ponytail`/`braids`/`long`/`messy` stay aligned.
 * @param {string} style
 * @returns {ReliefSlot[]}
 */
function _getRearAndStyleSlots(style) {
    /** @type {ReliefSlot[]} */
    const rear = [
        { pos: [-0.32, 3.14, -0.54], zone: 'rear' },
        { pos: [ 0.33, 3.13, -0.54], zone: 'rear' },
        { pos: [-0.22, 2.86, -0.56], zone: 'rear' },
        { pos: [ 0.20, 2.84, -0.56], zone: 'rear' },
    ];
    if (style === 'bun') {
        rear.push(
            { pos: [ 0.03, 3.38, -0.68], zone: 'style' },
            { pos: [-0.14, 3.31, -0.65], zone: 'style' },
            { pos: [ 0.15, 3.32, -0.64], zone: 'style' }
        );
        return rear;
    }
    rear.push({ pos: [0.02, 3.18, -0.56], zone: 'rear' });
    if (style === 'ponytail') {
        rear.push(
            { pos: [-0.07, 2.48, -0.69], zone: 'style' },
            { pos: [ 0.08, 2.18, -0.76], zone: 'style' }
        );
    } else if (style === 'long' || style === 'flowing') {
        rear.push(
            { pos: [-0.38, 2.38, -0.66], zone: 'style' },
            { pos: [ 0.38, 1.96, -0.72], zone: 'style' },
            { pos: [-0.18, 1.54, -0.76], zone: 'style' }
        );
    } else if (style === 'braids') {
        rear.push(
            { pos: [-0.41, 2.04, 0.58], zone: 'style' },
            { pos: [ 0.41, 2.04, 0.58], zone: 'style' }
        );
    } else if (style === 'messy') {
        rear.push(
            { pos: [-0.24, 2.54, -0.59], zone: 'style' },
            { pos: [ 0.24, 2.52, -0.59], zone: 'style' }
        );
    }
    return rear;
}

/**
 * Assemble style-appropriate micro-voxel relief slot array.
 * @param {string} style
 * @returns {ReliefSlot[]}
 */
function _getReliefSlots(style) {
    if (style === 'mohawk') return _MOHAWK_RELIEF_SLOTS;
    if (style === 'fade') return _FADE_RELIEF_SLOTS;
    if (style === 'bangs') {
        return [
            ..._CROWN_RELIEF_SLOTS,
            { pos: [-0.26, 3.17, 0.51], zone: 'front' },
            { pos: [ 0.26, 3.17, 0.51], zone: 'front' },
            ..._TEMPLE_RELIEF_SLOTS,
            ..._getRearAndStyleSlots(style),
        ];
    }
    return [
        ..._CROWN_RELIEF_SLOTS,
        ..._FRONT_RELIEF_SLOTS,
        ..._TEMPLE_RELIEF_SLOTS,
        ..._getRearAndStyleSlots(style),
    ];
}

/**
 * High-tier tactile micro-voxel relief pass (`0.08..0.13` cubes) in rich 3-tone shades
 * across top crown, front hairline (`y >= 3.06`), temples, and rear locks.
 * @param {VoxelGroup} group
 * @param {HairBuildOpts} opts
 * @param {string} style
 */
export function addHighMicroVoxelRelief(group, opts, style) {
    const { palette, rnd, planes } = opts;
    const slots = _getReliefSlots(style);
    const minKeep = Math.min(slots.length, 20);
    const maxKeep = Math.min(25, Math.max(minKeep, slots.length - Math.floor(rnd() * 3)));
    let placed = 0;
    for (let i = 0; i < slots.length; i++) {
        if (placed >= maxKeep) break;
        const remaining = slots.length - i;
        const needed = maxKeep - placed;
        if (remaining > needed && rnd() < 0.15) continue;

        const slot = slots[i];
        const w = 0.082 + rnd() * 0.044;
        const h = 0.080 + rnd() * 0.044;
        const d = 0.082 + rnd() * 0.044;
        const x = slot.pos[0] + (rnd() - 0.5) * 0.026 + i * 0.0005;
        let y = slot.pos[1] + (rnd() - 0.5) * 0.020 + i * 0.0004;
        if (slot.zone === 'front') {
            y = Math.max(y, 3.065 + h * 0.5);
        }
        const z = slot.pos[2] + (rnd() - 0.5) * 0.024 + i * 0.0004;
        const safe = resolveNonCoplanar([w, h, d, x, y, z], planes, _getReliefNudgeDir(slot));
        addSpec(group, opts, _pickZoneColor(slot.zone, palette, rnd), safe);
        placed++;
    }
}
