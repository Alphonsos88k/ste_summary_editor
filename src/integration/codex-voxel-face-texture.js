/**
 * @module codex-voxel-face-texture
 * Painted 64x64 pixel face texture for the head's front face: eyes (incl.
 * wink), per-expression mouths, cheek blush, nose, stubble, hairline and the
 * raccoon bandit mask.
 */

import { darken, hairColor, lighten, mixColor } from './codex-voxel-color.js';
import { EXPRESSIONS } from './codex-voxel-expressions.js';
import { canvasToTexture, pixelNoiseCanvas, texCache } from './codex-voxel-textures.js';

function _paintOneEye(px, eyeX, c, opts) {
    const { closed, innerBias } = opts;
    const lashCol = darken(c.skin, 0.42);
    if (closed) {
        // Joyful curved wink crescent arch
        px(eyeX + 1.0, 12.2, 5.0, 1.1, lashCol);
        px(eyeX + 0.2, 13.0, 1.5, 1.0, lashCol);
        px(eyeX + 5.3, 13.0, 1.5, 1.0, lashCol);
        px(eyeX + 1.8, 11.7, 3.4, 0.6, darken(lashCol, 0.1));
        return;
    }
    const irisX = innerBias > 0 ? eyeX + 2 : eyeX + 1;
    const irisDark = darken(c.eye, 0.16);
    const irisBright = lighten(c.eye, 0.16);
    const irisGlow = lighten(c.eye, 0.28);

    px(eyeX, 10.5, 7, 1, lashCol);
    px(eyeX, 11, 7, 5, '#faf7f0');
    px(irisX, 11, 4, 2.5, irisDark);
    px(irisX, 13.5, 4, 2.5, irisBright);
    px(irisX + 0.5, 15, 3, 1, irisGlow);
    px(irisX + 1, 12, 2, 3, '#141016');
    // Bright specular catchlights — signature MC Dungeons life-sparkle
    px(irisX + 0.5, 11.5, 1, 1, '#ffffff');
    px(irisX + 2.5, 14.5, 0.5, 0.5, '#ffffff');
}

function _paintFaceMouth(px, c, expression) {
    const lip = '#3e1e16';
    const crease = darken(c.skin, 0.18);
    if (expression === 'grin') {
        // Wide joyful toothy laugh — full-width teeth without dark [ ] side brackets
        px(10.5, 23.5, 11, 3.2, '#481c18');
        px(10.5, 23.5, 11, 1.6, '#fcf8f0');
        px(13.0, 25.1, 6, 1.4, '#d45a62');
        px(9.5, 23.0, 1.2, 1.0, crease);
        px(21.3, 23.0, 1.2, 1.0, crease);
        px(11.5, 26.6, 9, 0.6, darken(c.skin, 0.14));
        return;
    }
    if (expression === 'cheerful') {
        // Sweet warm crescent smile — no giant tooth block
        px(12.5, 24.8, 7, 1.0, lip);
        px(11.0, 24.0, 2.0, 1.0, lip);
        px(19.0, 24.0, 2.0, 1.0, lip);
        px(10.2, 23.3, 1.1, 0.8, crease);
        px(20.7, 23.3, 1.1, 0.8, crease);
        px(13.5, 26.0, 5, 0.6, darken(c.skin, 0.10));
        return;
    }
    if (expression === 'wink') {
        px(11.5, 23.8, 9, 2.3, '#421a16');
        px(11.5, 23.8, 9, 1.4, '#fcf8f0');
        px(20.5, 23.0, 1.4, 1.0, crease);
        px(10.3, 23.5, 1.1, 0.8, crease);
        return;
    }
    if (expression === 'fierce') {
        // Snarling bared teeth + prominent pointed fangs
        px(10.5, 23.5, 11, 3.0, '#2e1210');
        px(10.5, 23.5, 11, 1.2, '#f5efe4');
        px(11.5, 25.3, 9, 1.1, '#eae3d6');
        px(11.5, 23.5, 1.4, 2.2, '#fffbf2');
        px(19.1, 23.5, 1.4, 2.2, '#fffbf2');
        px(14.5, 24.5, 0.6, 1.1, '#2e1210');
        px(17.0, 24.5, 0.6, 1.1, '#2e1210');
        px(9.5, 25.2, 1.5, 1, '#2e1210');
        px(21.0, 25.2, 1.5, 1, '#2e1210');
        return;
    }
    if (expression === 'smirk') {
        px(12, 24.5, 5, 1, lip);
        px(16.5, 24, 3, 1, lip);
        px(19, 23.5, 1.5, 1, lip);
        px(17.5, 24, 1, 0.5, '#f6efe4');
        return;
    }
    if (expression === 'determined') {
        px(12.5, 24.5, 6, 1, lip);
        px(18, 24, 1.5, 1, lip);
        px(13.5, 25.5, 4, 0.5, darken(c.skin, 0.10));
        return;
    }
    if (expression === 'curious') {
        px(14.5, 23.5, 3, 2.5, lip);
        px(15, 24, 2, 1.5, '#682c26');
        return;
    }
    px(12.5, 24.5, 7, 1, lip);
    px(13.5, 25.5, 5, 0.5, darken(c.skin, 0.10));
}

function _paintRaccoonMask(px) {
    // White cheeks, muzzle bridge & light brow arches framing classic dark bandit mask (y = 2.66..2.84)
    px(1, 17, 11, 5.5, '#eef2f6');
    px(20, 17, 11, 5.5, '#eef2f6');
    px(12.5, 14, 7, 7, '#eef2f6');
    px(4, 8, 8.5, 1.8, '#eef2f6');
    px(19.5, 8, 8.5, 1.8, '#eef2f6');
    px(2.5, 10, 10.5, 6.8, '#22242c');
    px(19, 10, 10.5, 6.8, '#22242c');
    px(0.5, 11.5, 2.5, 4.5, '#22242c');
    px(29, 11.5, 2.5, 4.5, '#22242c');
}

function _paintStubble(px, c) {
    const hairCol = hairColor(c);
    const stubA = mixColor(c.skin, hairCol, 0.30);
    const stubB = mixColor(c.skin, hairCol, 0.18);
    px(4.5, 27, 23, 4.5, stubB);
    px(2.5, 22, 3, 7, stubB);
    px(26.5, 22, 3, 7, stubB);
    for (let gx = 3; gx <= 28; gx += 1.5) {
        for (let gy = 23; gy <= 31; gy += 1.5) {
            const inSide = gx < 6 || gx > 25.5;
            const inChin = gy >= 27.5 && gx >= 6 && gx <= 25.5;
            if (!inSide && !inChin) continue;
            const hash = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1;
            if (hash > 0.42) px(gx, gy, 0.9, 0.9, stubA);
        }
    }
    for (let gx = 12; gx <= 19.5; gx += 1.5) {
        px(gx, 22.2, 0.9, 0.7, stubB);
    }
}

function _paintFaceHairline(px, c, opts, hairCol) {
    const hairStyle = (c.hair_style ?? 'short').toLowerCase();
    if (hairStyle === 'bald') return;
    if (opts.banditMask && hairStyle !== 'hooded') {
        px(0, 0, 32, 4, darken(c.skin, 0.14));
        return;
    }
    if (opts.hasMane && hairStyle !== 'hooded') {
        px(0, 0, 32, 4, hairCol);
        return;
    }
    px(0, 0, 32, 6, hairCol);
    px(2, 6, 5, 2, hairCol);
    px(13, 6, 4, 1, hairCol);
    px(24, 6, 6, 2, hairCol);
}

// 64×64 expressive face texture (px helper scales 2× from 32-grid landmarks).
// Muzzled variants skip 2D nose/mouth (carried by the 2-tier 3D muzzle).
export function faceTexture(c, template, expression = 'smirk') {
    const expr = EXPRESSIONS.includes(expression) ? expression : 'smirk';
    const species = String(c.species ?? '').toLowerCase().trim();
    const facial = String(c.facial_hair ?? '').toLowerCase().trim();
    const banditMask = Boolean(c.bandit_mask ?? (species === 'raccoon'));
    const hasMane = Boolean(c.mane ?? (species === 'lion'));
    const hasMuzzle = c.muzzle !== undefined ? Boolean(c.muzzle) : (template === 'anthro_biped');
    const key = `face64|${c.skin}|${c.eye}|${c.hair}|${c.hair_style ?? ''}|${facial}|${species}|${banditMask}|${hasMane}|${hasMuzzle}|${template}|${expr}`;
    if (texCache.has(key)) return texCache.get(key);
    const size = 64;
    const { cv, ctx } = pixelNoiseCanvas(c.skin, size, key, { coverage: 0 });
    const px = (x, y, w, h, col) => {
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(x * 2), Math.round(y * 2), Math.max(1, Math.round(w * 2)), Math.max(1, Math.round(h * 2)));
    };

    const hairCol = hairColor(c);
    _paintFaceHairline(px, c, { banditMask, hasMane }, hairCol);

    if (banditMask) _paintRaccoonMask(px);

    // Subtle brow backing behind 3D eyebrow blocks
    const browY = expr === 'fierce' ? 8.5 : 8;
    const browBackCol = banditMask ? '#eef2f6' : hairCol;
    px(6, expr === 'curious' ? 7 : browY, 7, 1.5, browBackCol);
    px(19, browY, 7, 1.5, browBackCol);

    // Expressive eyes with 2-tone iris, upper lashes, and specular highlights
    _paintOneEye(px, 6, c, { closed: false, innerBias: 1 });
    _paintOneEye(px, 19, c, { closed: expr === 'wink', innerBias: -1 });

    // Soft rose/warm cheek blush (skip on masked characters)
    if (!banditMask) {
        let blushAmt = 0.25;
        if (expr === 'fierce' || expr === 'stoic') blushAmt = 0.12;
        if (species === 'orc') blushAmt = 0.08;
        const blushCol = mixColor(c.skin, '#e86870', blushAmt);
        px(4.5, 16.5, 4, 1.5, blushCol);
        px(23.5, 16.5, 4, 1.5, blushCol);
    }

    if (!hasMuzzle) {
        px(14.5, 16.5, 3, 4, darken(c.skin, 0.06));
        px(15, 17, 2, 2.5, lighten(c.skin, 0.04));
        px(14.5, 20, 0.5, 0.5, darken(c.skin, 0.16));
        px(17, 20, 0.5, 0.5, darken(c.skin, 0.16));
        if (facial === 'stubble') _paintStubble(px, c);
        _paintFaceMouth(px, c, expr);
    }

    const tex = canvasToTexture(cv);
    texCache.set(key, tex);
    return tex;
}
