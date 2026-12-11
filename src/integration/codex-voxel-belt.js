/**
 * @module codex-voxel-belt
 * Optional belt: belt accessory detection/colour, 3D buckle colour pick and
 * hip pouch; addBeltWithBuckle() sizes the belt off the live body scale.
 */

import { accTypeLower, normalizeScale } from './codex-voxel-outfit-kit.js';

/** @typedef {import('./codex-voxel-outfit-kit.js').BodyScale} BodyScale */
/** @typedef {import('./codex-voxel-outfit-kit.js').NormalizedScale} NormalizedScale */
/** @typedef {import('./codex-voxel-outfit-kit.js').VoxelCtx} VoxelCtx */

// ─── Belt & 3D buckle ─────────────────────────────────────────────────────

/**
 * Return true when a character spec includes an active belt accessory.
 * @param {Record<string, any>|null|undefined} spec
 * @returns {boolean}
 */
export function hasBeltAccessory(spec) {
    if (spec?.hasBelt) return true;
    const accs = Array.isArray(spec?.accessories) ? spec.accessories : [];
    return accs.some(a => accTypeLower(a) === 'belt');
}

/**
 * Resolve the active belt strap color from accessories or fallback to footwear leather.
 * @param {Record<string, any>|null|undefined} spec
 * @returns {string}
 */
export function resolveBeltColor(spec) {
    const accs = Array.isArray(spec?.accessories) ? spec.accessories : [];
    const beltAcc = accs.find(a => accTypeLower(a) === 'belt');
    if (typeof beltAcc === 'object' && beltAcc !== null && beltAcc.color) {
        return beltAcc.color;
    }
    return spec?.colors?.shoes || '#4a2a10';
}

/**
 * Attach a front-left diagonal hip pouch directly onto the waist belt.
 * @param {any} group
 * @param {string} beltColor
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
export function addBeltHipPouch(group, beltColor, scale, ctx) {
    if (group.userData?._hasBeltPouch) return;
    if (!group.userData) group.userData = {};
    group.userData._hasBeltPouch = true;

    const { bx, bz, shoulderScale, armW, bellyDepth, waistScale, hasShell } = scale;
    const waistBx = bx * waistScale;
    const bellyFrontZ = bz * 0.5 + bellyDepth;
    const beltW = Math.max(waistBx, bx) + 0.08;
    const beltFrontZ = bellyFrontZ + (hasShell ? 0.08 : 0.055);
    const handW = armW * 0.92;
    const armX = (bx * shoulderScale) * 0.5 + armW * 0.5 + 0.02;
    const maxSafeX = Math.max(0.22, armX - handW * 0.5 - 0.08);
    const pouchX = -Math.min(beltW * 0.36, maxSafeX, Math.max(0.24, waistBx * 0.42));
    const pouchZ = beltFrontZ + 0.04;
    const pouchCol = ctx.darken(beltColor || '#4a2a10', 0.05);

    const pouch = new ctx.THREE.Group();
    pouch.position.set(pouchX, 0.8, pouchZ);
    pouch.rotation.set(0, -0.22, 0);
    pouch.add(ctx.box(0.17, 0.19, 0.11, pouchCol, 0, 0, 0));
    pouch.add(ctx.box(0.185, 0.07, 0.125, ctx.lighten(pouchCol, 0.1), 0, 0.075, 0.004));
    pouch.add(ctx.box(0.05, 0.05, 0.03, '#d8b040', 0, 0.035, 0.062));
    group.add(pouch);
}

/**
 * Pick a high-contrast metallic buckle color for the given belt color.
 * @param {string} beltColor
 * @param {VoxelCtx} ctx
 * @returns {string}
 */
function _pickBuckleColor(beltColor, ctx) {
    const col = new ctx.THREE.Color(beltColor);
    const maxCh = Math.max(col.r, col.g, col.b);
    const minCh = Math.min(col.r, col.g, col.b);
    const luma = 0.299 * col.r + 0.587 * col.g + 0.114 * col.b;
    if (maxCh - minCh < 0.08 && luma > 0.35) {
        return ctx.lighten(beltColor, 0.35);
    }
    return '#d8b040';
}

/**
 * Add a waist belt strictly outside the torso (and belly) with a 3D framed
 * front buckle, recessed inner block, and optional belt-mounted hip pouch.
 * @param {any} group
 * @param {string} color
 * @param {BodyScale} bodyScale
 * @param {VoxelCtx} ctx
 * @param {{ withPouch?: boolean }} [opts]
 */
export function addBeltWithBuckle(group, color, bodyScale, ctx, opts = {}) {
    const scale = normalizeScale(bodyScale);
    const { bx, bz, bellyDepth, waistScale, hasShell } = scale;
    const bellyFrontZ = bz * 0.5 + bellyDepth;
    const beltW = Math.max(bx * waistScale, bx) + 0.08;
    const beltPad = hasShell ? 0.16 : 0.11;
    const beltD = bz + bellyDepth * 2 + beltPad;
    const beltCol = color || '#4a2a10';
    const buckleCol = _pickBuckleColor(beltCol, ctx);
    const recessCol = ctx.darken(beltCol, 0.22);
    const bzFront = bellyFrontZ + (hasShell ? 0.11 : 0.065);
    const recessZ = bzFront - 0.008;
    const prongZ = bzFront + 0.025;

    // Waist band centered at z = 0 hugging hips & belly without shelf overhang
    group.add(ctx.box(beltW, 0.22, beltD, beltCol, 0, 0.88, 0));

    // 4-bar 3D front buckle frame (staggered depth on side bars to avoid coplanar planes)
    ctx.boxes(group, buckleCol, [
        [0.3, 0.055, 0.07, 0, 0.9775, bzFront],
        [0.3, 0.055, 0.07, 0, 0.7825, bzFront],
        [0.054, 0.142, 0.066, -0.1225, 0.88, bzFront],
        [0.054, 0.142, 0.066, 0.1225, 0.88, bzFront],
    ]);

    // Recessed inner leather block + metallic prong stud
    group.add(ctx.box(0.188, 0.138, 0.05, recessCol, 0, 0.88, recessZ));
    group.add(ctx.box(0.06, 0.04, 0.03, buckleCol, -0.04, 0.88, prongZ));

    if (opts?.withPouch) {
        addBeltHipPouch(group, beltCol, scale, ctx);
    }
}
