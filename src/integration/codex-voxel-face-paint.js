/**
 * @module codex-voxel-face-paint
 * Expression painters for the 32-grid face texture: eye SHAPES (open, flat
 * lid, slanted angry/sad lids, half-lid sleepy, wide surprised, happy ^ arcs,
 * smiling squint, wink) and bold mouth shapes, one recipe per expression.
 *
 * Painter `px(x, y, w, h, colour, glow?)` draws in 32-grid units; `glow`
 * also writes the pixel into the emissive mask (eyes/teeth stay true to the
 * spec colour under tinted stage lights).
 */

import { darken, mixColor } from './codex-voxel-color.js';

/** @typedef {(x: number, y: number, w: number, h: number, col: string, glow?: string|boolean) => void} PxFn */

// Per expression: eye shape for [viewer-left eye, viewer-right eye] + mouth + blush
export const FACE_RECIPES = {
    stoic:      { eyes: ['flat', 'flat'],         mouth: 'stoic',      blush: 0.1 },
    cheerful:   { eyes: ['happy', 'happy'],       mouth: 'cheerful',   blush: 0.42 },
    grin:       { eyes: ['squint', 'squint'],     mouth: 'grin',       blush: 0.36 },
    smirk:      { eyes: ['flat', 'narrow'],       mouth: 'smirk',      blush: 0.16 },
    fierce:     { eyes: ['angry', 'angry'],       mouth: 'fierce',     blush: 0.05 },
    sad:        { eyes: ['sad', 'sadTear'],       mouth: 'sad',        blush: 0.12 },
    curious:    { eyes: ['wide', 'wide'],         mouth: 'curious',    blush: 0.2 },
    determined: { eyes: ['focused', 'focused'],   mouth: 'determined', blush: 0.08 },
    sleepy:     { eyes: ['sleepy', 'sleepy'],     mouth: 'sleepy',     blush: 0.18 },
    wink:       { eyes: ['open', 'happy'],        mouth: 'wink',       blush: 0.34 },
};

const _SCLERA = '#fbfaf5';
const _PUPIL  = '#120e14';
const _TEETH  = '#fbf6ec';

function _eyeColors(c) {
    return {
        lash:   mixColor('#1c1214', c.skin, 0.12),
        lid:    darken(c.skin, 0.1),
        iris:   c.eye,
        irisDk: darken(c.eye, 0.24),
    };
}

// Open eye: lash line, sclera, two-tone iris looking slightly inward, pupil,
// white catchlight. `look` shifts the iris down (sad) in grid units.
function _openEye(px, x0, side, col, look = 0) {
    const irisX = side < 0 ? x0 + 2.4 : x0 + 0.6;
    px(x0 - 0.4, 9.9, 7.8, 1.4, col.lash);
    px(x0, 11.2, 7, 4.8, _SCLERA, '#8a8a86');
    px(irisX, 11.2 + look, 4, 4.8 - look, col.iris, true);
    px(irisX, 11.2 + look, 4, 1.5, col.irisDk, true);
    px(irisX + 1.2, 12.3 + look, 1.6, 2.6, _PUPIL);
    px(irisX + 0.3, 11.7 + look, 1.3, 1.3, '#ffffff', true);
    px(irisX + 2.7, 14.5, 0.7, 0.7, '#ffffff', true);
}

// Upper lid covering the top of the eye; height runs outer → inner corner
function _lid(px, x0, side, col, outerH, innerH) {
    for (let k = 0; k < 7; k++) {
        const towardInner = side < 0 ? k / 6 : 1 - k / 6;
        const h = outerH + (innerH - outerH) * towardInner;
        if (h > 0.05) px(x0 + k, 11.1, 1, h, col.lid);
        px(x0 + k - 0.05, 10.6 + h, 1.1, 1.3, col.lash);
    }
    px(x0 - 0.4, 9.9, 7.8, 1.2, col.skinHide);
}

function _happyArc(px, x0, col) {
    px(x0 + 2, 11.4, 3, 1.5, col.lash);
    px(x0 + 0.7, 12.5, 1.7, 1.5, col.lash);
    px(x0 + 4.6, 12.5, 1.7, 1.5, col.lash);
    px(x0 - 0.2, 13.8, 1.3, 1.5, col.lash);
    px(x0 + 5.9, 13.8, 1.3, 1.5, col.lash);
}

const _EYE_PAINTERS = {
    open:    (px, x0, side, col) => _openEye(px, x0, side, col),
    flat:    (px, x0, side, col) => { _openEye(px, x0, side, col); _lid(px, x0, side, col, 1.0, 1.0); },
    narrow:  (px, x0, side, col) => { _openEye(px, x0, side, col); _lid(px, x0, side, col, 1.9, 1.6); },
    focused: (px, x0, side, col) => { _openEye(px, x0, side, col); _lid(px, x0, side, col, 0.7, 2.2); },
    angry:   (px, x0, side, col) => {
        _openEye(px, x0, side, col);
        _lid(px, x0, side, col, 0.3, 3.0);
        px(x0, 15.0, 7, 1.0, col.lid);
    },
    sad:     (px, x0, side, col) => { _openEye(px, x0, side, col, 0.8); _lid(px, x0, side, col, 2.6, 0.3); },
    sadTear: (px, x0, side, col) => {
        _EYE_PAINTERS.sad(px, x0, side, col);
        const tx = side < 0 ? x0 + 5.6 : x0 + 0.4;
        px(tx, 16.2, 1.1, 1.8, '#a8dcff', true);
        px(tx + 0.1, 18.0, 0.9, 0.8, '#d4efff', true);
    },
    sleepy:  (px, x0, side, col) => {
        _openEye(px, x0, side, col, 1.0);
        px(x0, 11.1, 7, 2.9, col.lid);
        px(x0 - 0.3, 13.6, 7.6, 1.5, col.lash);
        px(x0 - 0.4, 9.9, 7.8, 1.2, col.skinHide);
    },
    wide:    (px, x0, side, col) => {
        px(x0 - 0.5, 8.6, 8, 1.3, col.lash);
        px(x0 - 0.3, 9.8, 7.6, 7, _SCLERA, '#8a8a86');
        const ix = x0 + 2.1;
        px(ix, 11.2, 3.4, 3.6, col.iris, true);
        px(ix, 11.2, 3.4, 1.1, col.irisDk, true);
        px(ix + 1.0, 12.2, 1.4, 1.6, _PUPIL);
        px(ix + 0.2, 11.5, 1.1, 1.1, '#ffffff', true);
    },
    squint:  (px, x0, side, col) => {
        _openEye(px, x0, side, col);
        _lid(px, x0, side, col, 0.8, 0.8);
        px(x0, 14.6, 7, 1.6, col.skinHide);
        px(x0 + 1.4, 13.9, 4.2, 0.9, col.skinHide);
        px(x0 + 0.6, 14.4, 1.2, 0.7, col.lash);
        px(x0 + 5.2, 14.4, 1.2, 0.7, col.lash);
    },
    happy:   (px, x0, side, col) => _happyArc(px, x0, col),
};

/**
 * Paint both eyes for an expression.
 * @param {PxFn} px
 * @param {Record<string, any>} c colours (skin, eye)
 * @param {string} expr canonical expression
 */
export function paintEyes(px, c, expr) {
    const recipe = FACE_RECIPES[expr] ?? FACE_RECIPES.stoic;
    const col = { ..._eyeColors(c), skinHide: c.skin };
    _EYE_PAINTERS[recipe.eyes[0]]?.(px, 6, -1, col);
    _EYE_PAINTERS[recipe.eyes[1]]?.(px, 19, 1, col);
}

// ─── Mouths ───────────────────────────────────────────────────────────────

function _mouthColors(c) {
    return {
        line:     mixColor('#3c1612', c.skin, 0.12),
        inside:   '#4a1414',
        tongue:   '#d0606a',
        crease:   darken(c.skin, 0.16),
        chin:     darken(c.skin, 0.09),
    };
}

const _MOUTH_PAINTERS = {
    stoic: (px, m) => {
        px(11.8, 24.3, 8.4, 1.4, m.line);
        px(13.5, 26.4, 5, 0.7, m.chin);
    },
    cheerful: (px, m) => {
        px(12.4, 25.2, 7.2, 1.5, m.line);
        px(10.9, 24.3, 1.8, 1.5, m.line);
        px(19.3, 24.3, 1.8, 1.5, m.line);
        px(9.9, 23.2, 1.4, 1.5, m.line);
        px(20.7, 23.2, 1.4, 1.5, m.line);
        px(13.5, 27.0, 5, 0.6, m.chin);
    },
    grin: (px, m) => {
        px(9.4, 22.3, 13.2, 0.8, m.line);
        px(9.8, 23.0, 12.4, 3.0, m.inside);
        px(10.8, 26.0, 10.4, 1.3, m.inside);
        px(12.6, 27.3, 6.8, 0.9, m.inside);
        px(10.2, 23.0, 11.6, 1.5, _TEETH, '#707070');
        px(13.2, 25.6, 5.6, 1.7, m.tongue);
        px(8.9, 22.0, 1.0, 1.6, m.crease);
        px(22.1, 22.0, 1.0, 1.6, m.crease);
    },
    smirk: (px, m) => {
        px(11.2, 25.0, 6.2, 1.4, m.line);
        px(17.0, 24.2, 2.6, 1.4, m.line);
        px(19.3, 23.3, 2.0, 1.4, m.line);
        px(17.6, 25.2, 1.8, 0.7, _TEETH, '#606060');
        px(21.8, 22.6, 0.9, 1.5, m.crease);
    },
    fierce: (px, m) => {
        px(9.4, 22.5, 13.2, 0.8, m.line);
        px(9.9, 23.2, 12.2, 3.6, '#341010');
        px(10.3, 23.2, 11.4, 1.2, _TEETH, '#707070');
        px(10.8, 25.7, 10.4, 1.1, '#e6dccb', '#505050');
        px(11.0, 24.3, 1.3, 1.4, _TEETH, '#707070');
        px(19.7, 24.3, 1.3, 1.4, _TEETH, '#707070');
        px(8.8, 25.6, 1.3, 1.8, m.line);
        px(21.9, 25.6, 1.3, 1.8, m.line);
    },
    sad: (px, m) => {
        px(12.4, 23.7, 7.2, 1.5, m.line);
        px(10.9, 24.6, 1.8, 1.5, m.line);
        px(19.3, 24.6, 1.8, 1.5, m.line);
        px(9.9, 25.7, 1.4, 1.5, m.line);
        px(20.7, 25.7, 1.4, 1.5, m.line);
        px(13.6, 25.6, 4.8, 0.6, m.chin);
    },
    curious: (px, m) => {
        px(14.4, 22.6, 3.2, 0.9, m.line);
        px(13.4, 23.4, 5.2, 4.0, m.line);
        px(14.4, 27.3, 3.2, 0.9, m.line);
        px(14.3, 23.4, 3.4, 3.9, m.inside);
        px(14.7, 25.9, 2.6, 1.2, m.tongue);
    },
    determined: (px, m) => {
        px(11.8, 24.2, 8.4, 1.5, m.line);
        px(19.8, 24.9, 1.4, 1.3, m.line);
        px(10.9, 24.9, 1.2, 1.1, m.line);
        px(13.0, 26.4, 6, 0.8, m.chin);
    },
    sleepy: (px, m) => {
        px(13.8, 24.8, 4.4, 1.2, m.line);
        px(14.4, 26.3, 3.2, 0.6, m.chin);
    },
    wink: (px, m) => {
        px(11.0, 23.3, 9.6, 0.7, m.line);
        px(11.3, 24.0, 9.0, 2.0, m.inside);
        px(12.6, 26.0, 6.6, 1.0, m.inside);
        px(11.6, 24.0, 8.4, 1.2, _TEETH, '#707070');
        px(13.6, 25.4, 4.4, 1.3, m.tongue);
        px(20.4, 22.4, 1.4, 1.4, m.line);
        px(21.6, 21.6, 1.0, 1.3, m.crease);
        px(10.2, 23.4, 1.1, 1.0, m.line);
    },
};

/**
 * Paint the mouth (and chin crease) for an expression.
 * @param {PxFn} px
 * @param {Record<string, any>} c
 * @param {string} expr
 */
export function paintMouth(px, c, expr) {
    const recipe = FACE_RECIPES[expr] ?? FACE_RECIPES.stoic;
    _MOUTH_PAINTERS[recipe.mouth]?.(px, _mouthColors(c));
}

/**
 * Cheek blush strength for an expression (0 … ~0.45), damped for orcs.
 * @param {string} expr
 * @param {string} species
 * @returns {number}
 */
export function blushAmount(expr, species) {
    const base = (FACE_RECIPES[expr] ?? FACE_RECIPES.stoic).blush;
    return species === 'orc' ? base * 0.4 : base;
}
