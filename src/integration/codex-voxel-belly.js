/**
 * @module codex-voxel-belly
 * Belly geometry: a minimalist 3-block low-poly dad-bod lower abdomen
 * sitting below the pectorals and tucking neatly above the belt line,
 * plus the anthro lighter belly-fur strip.
 *
 * Reads from bodyScale: bx, bz, waistScale, shoulderScale, armW, bellyDepth.
 */

import { box, rotBox } from './codex-voxel-materials.js';
import { BODY_Y } from './codex-voxel-runtime.js';

// Lighter belly fur strip overlaid on torso front — anthro all tiers
export function addBellyZone(g, c, bodyScale) {
    const bellyColor = c.zones?.belly;
    if (!bellyColor || bodyScale.bellyDepth >= 0.08) return;
    g.add(box(bodyScale.bx * 0.65, 0.85, 0.06, bellyColor, 0, BODY_Y.CHEST - 0.1, bodyScale.bz * 0.5 + 0.04));
}

/**
 * Dad-bod belly sizing for a body scale (shared with body.js).
 * @param {Record<string, any>} bodyScale needs bx, bz; optional waistScale, bellyDepth
 * @param {boolean} [isShell] true under closed hoodies/tunics: shallower so the shell still covers it
 * @returns {{ forward: number, side: number, halfW: number, depth: number }}
 */
export function bellyProfile(bodyScale, isShell = false) {
    const depth = Math.max(0, bodyScale.bellyDepth ?? 0);
    const waistW = bodyScale.bx * (bodyScale.waistScale ?? 1);
    const baseForward = depth > 0 ? depth * 1.05 + 0.02 : 0;
    const forward = isShell ? depth * 0.75 : baseForward;
    const side = depth * (isShell ? 0.06 : 0.14);
    return { forward, side, halfW: waistW * 0.5 + side, depth };
}

// Keep block side faces off the torso side planes (coplanar faces z-fight)
function _clearOfTorso(halfW, torsoHalfs) {
    for (const t of torsoHalfs) {
        if (Math.abs(halfW - t) < 0.016) return t + 0.018;
    }
    return halfW;
}

/**
 * Grounded 3-block minimalist dad-bod belly: one main lower-abdomen block
 * plus angled upper-slope and lower-tuck facets with flat normals and matte
 * shading (no pancake slices).
 * @param {any} g
 * @param {Record<string, any>} c
 * @param {Record<string, any>} bodyScale
 * @param {any} _shirtBodyTex (unused: flat uniform color matches shirt base)
 * @param {string} outfitSty
 */
export function addBellyDome(g, c, bodyScale, _shirtBodyTex, outfitSty) {
    const { bx, bz, shoulderScale = 1, waistScale = 1 } = bodyScale;
    const isShell = Boolean(bodyScale.hasShell) && /hoodie|tunic/.test(outfitSty ?? '');
    const prof = bellyProfile(bodyScale, isShell);
    if (prof.depth <= 0 || prof.forward < 0.02) return;

    const front = bz * 0.5;
    const back = -bz * 0.25;
    const waistHalf = bx * waistScale * 0.5;
    const torsoHalfs = [waistHalf, bx * shoulderScale * 0.5];
    const openJacket = /open_jacket|coat|jacket/.test(outfitSty ?? '');
    const widthFactor = openJacket ? 0.62 : 1;
    const armInner = (bx * shoulderScale) * 0.5 - 0.015;
    const targetHalfW = Math.min((waistHalf * 0.88 + prof.side) * widthFactor, armInner);
    const coreHalf = Math.min(_clearOfTorso(targetHalfW, torsoHalfs), armInner);
    const coreW = coreHalf * 2;
    const color = (isShell ? null : c.zones?.belly) ?? c.shirt ?? '#888888';

    const frontZ = front + prof.forward;
    g.add(box(coreW, 0.32, frontZ - back, color, 0, 1.15, (frontZ + back) * 0.5));

    const slopeD = prof.forward * 0.85 + 0.14;
    const slopeZ = frontZ - 0.01 - (0.11 * Math.sin(0.34) + slopeD * 0.5 * Math.cos(0.34));
    const upperSlope = box(coreW * 0.94, 0.22, slopeD, color, 0, 1.35, slopeZ);
    g.add(rotBox(upperSlope, [-0.34, 0, 0]));

    const tuckD = prof.forward * 0.80 + 0.12;
    const tuckZ = frontZ - 0.01 - (0.075 * Math.sin(0.36) + tuckD * 0.5 * Math.cos(0.36));
    const lowerTuck = box(coreW * 0.92, 0.15, tuckD, color, 0, 0.97, tuckZ);
    g.add(rotBox(lowerTuck, [0.36, 0, 0]));
}
