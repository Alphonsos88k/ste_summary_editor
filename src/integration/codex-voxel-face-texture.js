/**
 * @module codex-voxel-face-texture
 * Painted 64x64 pixel face texture for the head's front face: expression eyes
 * and mouths (codex-voxel-face-paint), cheek blush, nose, stubble, hairline
 * and the raccoon bandit mask — plus a matching emissive mask so eyes and
 * teeth keep their true colours under tinted stage lights.
 */

import { darken, hairColor, lighten, mixColor } from './codex-voxel-color.js';
import { FACE_RECIPES, blushAmount, paintEyes, paintMouth } from './codex-voxel-face-paint.js';
import { canvasToTexture, pixelNoiseCanvas, texCache } from './codex-voxel-textures.js';

/**
 * Canonical expression the face painter can draw (unknown → stoic).
 * @param {string} expression
 * @returns {string}
 */
export function faceExpression(expression) {
    const e = String(expression ?? '').toLowerCase();
    return FACE_RECIPES[e] ? e : 'stoic';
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
    if (hairStyle === 'bald' || hairStyle === 'mohawk') return;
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

function _paintBlush(px, c, expr, species) {
    const amt = blushAmount(expr, species);
    if (amt <= 0.02) return;
    const blushCol = mixColor(c.skin, '#ff5a6a', amt);
    px(3.4, 16.8, 5, 2, blushCol);
    px(23.6, 16.8, 5, 2, blushCol);
}

function _paintNose(px, c) {
    px(14.5, 16.5, 3, 4, darken(c.skin, 0.06));
    px(15, 17, 2, 2.5, lighten(c.skin, 0.04));
    px(14.5, 20, 0.5, 0.5, darken(c.skin, 0.16));
    px(17, 20, 0.5, 0.5, darken(c.skin, 0.16));
}

// Emissive-mask colour for a painted pixel: true → its own colour, a string →
// that colour (dimmer glow), falsy → black (painting over a glow hides it)
function _glowFill(col, glow) {
    if (!glow) return '#000000';
    return glow === true ? col : glow;
}

function _faceTraits(c, template) {
    const species = String(c.species ?? '').toLowerCase().trim();
    return {
        species,
        facial: String(c.facial_hair ?? '').toLowerCase().trim(),
        banditMask: Boolean(c.bandit_mask ?? (species === 'raccoon')),
        hasMane: Boolean(c.mane ?? (species === 'lion')),
        hasMuzzle: c.muzzle !== undefined ? Boolean(c.muzzle) : (template === 'anthro_biped'),
    };
}

// 64×64 expressive face texture (px helper scales 2× from 32-grid landmarks)
// + emissive mask. Muzzled variants skip the 2D nose/mouth (the 3D muzzle
// carries them). Returns { map, glow }.
export function faceTexture(c, template, expression = 'smirk') {
    const expr = faceExpression(expression);
    const t = _faceTraits(c, template);
    const key = `face64|${c.skin}|${c.eye}|${c.hair}|${c.hair_style ?? ''}|${t.facial}|${t.species}|${t.banditMask}|${t.hasMane}|${t.hasMuzzle}|${template}|${expr}`;
    if (texCache.has(key)) return texCache.get(key);
    const size = 64;
    const { cv, ctx } = pixelNoiseCanvas(c.skin, size, key, { coverage: 0 });
    const glowCv = document.createElement('canvas');
    glowCv.width = glowCv.height = size;
    const gctx = glowCv.getContext('2d');
    gctx.fillStyle = '#000000';
    gctx.fillRect(0, 0, size, size);
    const rect = (g, x, y, w, h) => g.fillRect(Math.round(x * 2), Math.round(y * 2), Math.max(1, Math.round(w * 2)), Math.max(1, Math.round(h * 2)));
    /** @type {import('./codex-voxel-face-paint.js').PxFn} */
    const px = (x, y, w, h, col, glow) => {
        ctx.fillStyle = col;
        rect(ctx, x, y, w, h);
        // Mask follows the paint: glowing pixels light up, anything painted over them goes dark
        gctx.fillStyle = _glowFill(col, glow);
        rect(gctx, x, y, w, h);
    };

    _paintFaceHairline(px, c, { banditMask: t.banditMask, hasMane: t.hasMane }, hairColor(c));
    if (t.banditMask) _paintRaccoonMask(px);
    paintEyes(px, c, expr);
    if (!t.banditMask) _paintBlush(px, c, expr, t.species);
    if (!t.hasMuzzle) {
        _paintNose(px, c);
        if (t.facial === 'stubble') _paintStubble(px, c);
        paintMouth(px, c, expr);
    }

    const out = { map: canvasToTexture(cv), glow: canvasToTexture(glowCv) };
    texCache.set(key, out);
    return out;
}
