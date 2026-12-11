/**
 * @module codex-voxel-belly
 * Belly geometry: the stepped belly dome (soft and rotund variants, narrowed
 * under open jackets) and the anthro lighter belly-fur strip.
 */

import { lighten } from './codex-voxel-color.js';
import { box, noShadowBox, texBox } from './codex-voxel-materials.js';
import { BODY_Y } from './codex-voxel-runtime.js';

// Lighter belly fur strip overlaid on torso front — anthro all tiers
export function addBellyZone(g, c, bodyScale) {
    const bellyColor = c.zones?.belly;
    if (!bellyColor || bodyScale.bellyDepth >= 0.08) return;
    g.add(box(bodyScale.bx * 0.65, 0.85, 0.06, bellyColor, 0, BODY_Y.CHEST - 0.1, bodyScale.bz * 0.5 + 0.04));
}

function _bellyLayer(w, h, d, y, z, col, shirtBodyTex) {
    const m = col ? noShadowBox(w, h, d, col, 0, y, z) : texBox(w, h, d, shirtBodyTex, 0, y, z);
    m.castShadow = false;
    return m;
}

function _bellyTierColor(bellyHex, tone) {
    if (!bellyHex) return null;
    return tone > 0 ? lighten(bellyHex, tone) : bellyHex;
}

function _addRotundBellyDome(g, bodyScale, bellyHex, shirtBodyTex, isJacket) {
    const { bx, bz, bellyDepth } = bodyScale;
    const frontBase = bz * 0.5;
    // Smooth 4-tier rotund tapered dome spanning y = 0.90..1.66 (no boxy ledges or shelf shadows)
    const tiers = [
        { wf: isJacket ? 0.56 : 0.94, h: 0.76, y: 1.28, df: 0.42, pad: 0.14, zOff: -0.05, tone: 0 },
        { wf: isJacket ? 0.50 : 0.82, h: 0.60, y: 1.24, df: 0.70, pad: 0.10, zOff: -0.03, tone: 0 },
        { wf: isJacket ? 0.42 : 0.66, h: 0.44, y: 1.22, df: 0.90, pad: 0.08, zOff: -0.02, tone: 0.02 },
        { wf: isJacket ? 0.32 : 0.48, h: 0.26, y: 1.21, df: 1.04, pad: 0.06, zOff: -0.01, tone: 0.04 },
    ];
    for (const t of tiers) {
        const col = _bellyTierColor(bellyHex, t.tone);
        const d = bellyDepth * t.df + t.pad;
        const z = frontBase + bellyDepth * (t.df * 0.5) + t.zOff;
        g.add(_bellyLayer(bx * t.wf, t.h, d, t.y, z, col, shirtBodyTex));
    }
}

export function addBellyDome(g, c, bodyScale, shirtBodyTex, outfitSty) {
    const { bx, bz, bellyDepth } = bodyScale;
    const isJacket = /open_jacket|coat|jacket/.test(outfitSty);
    const bellyHex = c.zones?.belly;
    if (bellyDepth >= 0.14) {
        _addRotundBellyDome(g, bodyScale, bellyHex, shirtBodyTex, isJacket);
        return;
    }

    const frontBase = bz * 0.5;
    const w1 = isJacket ? bx * 0.54 : bx * 0.86;
    const w2 = isJacket ? bx * 0.38 : bx * 0.62;
    g.add(_bellyLayer(w1, 0.64, bellyDepth * 0.75 + 0.08, 1.26, frontBase + bellyDepth * 0.32 - 0.02, bellyHex, shirtBodyTex));
    if (bellyDepth >= 0.07) {
        const outerCol = _bellyTierColor(bellyHex, 0.03);
        g.add(_bellyLayer(w2, 0.42, bellyDepth * 0.55 + 0.06, 1.24, frontBase + bellyDepth * 0.68 - 0.01, outerCol, shirtBodyTex));
    }
}
