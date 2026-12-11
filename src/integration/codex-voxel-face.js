/**
 * @module codex-voxel-face
 * 3D face relief on the head: thick per-expression eyebrows with strong
 * angles, a brow ridge and lip/teeth relief (medium/high), the sculpted nose,
 * per-expression muzzle mouths for anthro heads, then tusks and side ears.
 */

import { addOrcTusks, addSideEars } from './codex-voxel-appendages.js';
import { darken, hairColor, mixColor } from './codex-voxel-color.js';
import { faceExpression } from './codex-voxel-face-texture.js';
import { box, noShadowBox, rotBox } from './codex-voxel-materials.js';
import { BODY_Y } from './codex-voxel-runtime.js';

// Brow offsets (y) and tilt (rz) per expression. Left brow = viewer-left.
// Negative lrz / positive rrz drops the INNER ends (angry V); the reverse
// lifts them (sad / worried).
const _BROW_ANGLES = {
    fierce:     { ly: -0.05,  ry: -0.05,  lrz: -0.50, rrz:  0.50 },
    determined: { ly: -0.03,  ry: -0.03,  lrz: -0.26, rrz:  0.26 },
    curious:    { ly:  0.085, ry:  0.085, lrz:  0.12, rrz: -0.12 },
    smirk:      { ly: -0.015, ry:  0.07,  lrz: -0.08, rrz:  0.18 },
    cheerful:   { ly:  0.05,  ry:  0.05,  lrz:  0.14, rrz: -0.14 },
    grin:       { ly:  0.06,  ry:  0.06,  lrz:  0.10, rrz: -0.10 },
    wink:       { ly:  0.05,  ry: -0.05,  lrz:  0.12, rrz:  0.22 },
    sad:        { ly:  0.03,  ry:  0.03,  lrz:  0.42, rrz: -0.42 },
    sleepy:     { ly: -0.035, ry: -0.035, lrz:  0.08, rrz: -0.08 },
    stoic:      { ly: -0.015, ry: -0.015, lrz:  0,    rrz:  0    },
};

function _addBrows3D(g, c, expression, headW, headH) {
    const cfg = _BROW_ANGLES[expression] ?? _BROW_ANGLES.stoic;
    let browCol = darken(hairColor(c), 0.06);
    let bw = 0.26;
    let bh = 0.078;
    let bd = 0.056;
    if (c.bandit_mask) {
        browCol = '#eef2f6';
    } else if (c.species === 'orc') {
        browCol = darken(c.skin, 0.28);
        bw = 0.28; bh = 0.096; bd = 0.07;
    }
    const by = BODY_Y.HEAD + 0.255 * headH;
    const bx = 0.21 * headW;
    g.add(rotBox(noShadowBox(bw, bh, bd, browCol, -bx, by + cfg.ly, 0.524), [0, 0, cfg.lrz]));
    g.add(rotBox(noShadowBox(bw, bh, bd, browCol,  bx, by + cfg.ry, 0.524), [0, 0, cfg.rrz]));
}

// Brow ridge — a low skin shelf tucked under each brow, tilted with it, so
// the brows read as sculpted mass that catches the key light
function _addBrowRidge(g, c, expression, headW, headH) {
    const cfg = _BROW_ANGLES[expression] ?? _BROW_ANGLES.stoic;
    const heavy = c.species === 'orc';
    const h = heavy ? 0.09 : 0.06;
    const d = heavy ? 0.05 : 0.026;
    const by = BODY_Y.HEAD + 0.235 * headH;
    const bx = 0.21 * headW;
    const col = darken(c.skin, 0.05);
    g.add(rotBox(noShadowBox(0.3, h, d, col, -bx, by + cfg.ly, 0.5 + d / 2), [0, 0, cfg.lrz]));
    g.add(rotBox(noShadowBox(0.3, h, d, col,  bx, by + cfg.ry, 0.5 + d / 2), [0, 0, cfg.rrz]));
}

// Lip / teeth relief, in face-texture grid units (32 across the face):
// [gx centre, gy centre, width, height, kind]
const _MOUTH_RELIEF = {
    grin:       [[16, 23.75, 11.6, 1.5, 'teeth'], [16, 28.5, 6, 0.7, 'lip']],
    fierce:     [[16, 23.8, 11.4, 1.2, 'teeth'], [16, 26.25, 10.4, 1.1, 'teethDim']],
    wink:       [[16, 24.6, 8.4, 1.2, 'teeth'], [16, 27.4, 6, 0.7, 'lip']],
    cheerful:   [[16, 26.9, 6, 0.7, 'lip']],
    stoic:      [[16, 26.1, 5, 0.7, 'lip']],
    determined: [[16, 26.2, 5.6, 0.8, 'lip']],
    sad:        [[16, 25.6, 4.4, 0.7, 'lip']],
    smirk:      [[15, 26.6, 4.4, 0.7, 'lip']],
    sleepy:     [[16, 26.3, 3.2, 0.6, 'lip']],
    curious:    [[16, 28.6, 3.4, 0.7, 'lip']],
};

function _reliefColor(kind, c) {
    if (kind === 'teeth') return '#fbf6ec';
    if (kind === 'teethDim') return '#e6dccb';
    return mixColor(darken(c.skin, 0.04), '#c46a62', 0.2);
}

function _addMouthRelief3D(g, c, expression, headW, headH) {
    const facial = (c.facial_hair ?? '').toLowerCase();
    if (facial && facial !== 'none' && facial !== 'stubble') return;
    for (const [gx, gy, gw, gh, kind] of _MOUTH_RELIEF[expression] ?? []) {
        const x = ((gx - 16) / 32) * headW;
        const y = BODY_Y.HEAD + ((16 - gy) / 32) * headH;
        const depth = kind === 'lip' ? 0.022 : 0.028;
        g.add(noShadowBox((gw / 32) * headW, (gh / 32) * headH, depth, _reliefColor(kind, c), x, y, 0.5 + depth / 2));
    }
}

// Anthro muzzle mouth: line / smile corners / frown corners / open O / snarl
function _addMuzzleMouth(g, c, expression, mouthZ) {
    const dark = darken(c.skin, 0.36);
    const y = 2.275;
    const add = (w, h, x, yy) => g.add(noShadowBox(w, h, 0.032, dark, x, yy, mouthZ));
    const fangs = () => {
        g.add(noShadowBox(0.045, 0.042, 0.03, '#f8f4ea', -0.08, y - 0.01, mouthZ + 0.003));
        g.add(noShadowBox(0.045, 0.042, 0.03, '#f8f4ea',  0.08, y - 0.01, mouthZ + 0.003));
    };
    if (expression === 'curious') { add(0.09, 0.08, 0, y - 0.02); return; }
    if (expression === 'fierce') { add(0.26, 0.075, 0, y - 0.02); fangs(); return; }
    const smirkShift = expression === 'smirk' ? 0.025 : 0;
    add(0.22, 0.036, smirkShift, y);
    if (['cheerful', 'grin', 'wink'].includes(expression)) {
        add(0.05, 0.036, -0.12, y + 0.025);
        add(0.05, 0.036,  0.12, y + 0.025);
        fangs();
    } else if (expression === 'sad') {
        add(0.05, 0.036, -0.12, y - 0.028);
        add(0.05, 0.036,  0.12, y - 0.028);
    } else if (expression === 'smirk') {
        add(0.05, 0.036, 0.14, y + 0.025);
    }
}

export function addFace(g, c, template, opts = {}) {
    const {
        tier = 'high',
        bodyScale = { headW: 1, headH: 1 },
        species = '',
        earStyle = 'human',
        hasMuzzle = false,
        hasTusks = false,
    } = opts;
    const expression = faceExpression(opts.expression ?? 'smirk');
    const headW = bodyScale?.headW ?? 1;
    const headH = bodyScale?.headH ?? 1;
    const relief = tier !== 'minimum';

    _addBrows3D(g, c, expression, headW, headH);
    if (relief && !c.bandit_mask) _addBrowRidge(g, c, expression, headW, headH);

    if (hasMuzzle) {
        const muzzleCol = c.zones?.face_mask ?? darken(c.skin, 0.07);
        const mouthZ = species === 'raccoon' ? 0.675 : 0.715;
        g.add(box(0.34, 0.08, 0.22, darken(muzzleCol, 0.08), 0, 2.23, 0.54));
        _addMuzzleMouth(g, c, expression, mouthZ);
        if (hasTusks) addOrcTusks(g, headW, true);
        addSideEars(g, c, earStyle, headW, headH, tier);
        return;
    }

    // Protruding 3D voxel nose (non-shadow-casting to avoid mustache/lip stripes)
    const noseCol = mixColor(darken(c.skin, 0.05), '#e08878', species === 'orc' ? 0.05 : 0.14);
    const noseW = species === 'orc' ? 0.16 : 0.13;
    g.add(noShadowBox(noseW, 0.15, 0.08, noseCol, 0, BODY_Y.HEAD - 0.08 * headH, 0.525));

    if (relief) _addMouthRelief3D(g, c, expression, headW, headH);
    if (hasTusks) addOrcTusks(g, headW, false);
    addSideEars(g, c, earStyle, headW, headH, tier);
}
