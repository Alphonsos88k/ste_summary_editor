/**
 * @module codex-voxel-face
 * 3D face relief on the head: per-expression eyebrow angles, sculpted nose,
 * mouth/teeth relief, muzzle mouth line, then tusks and side ears.
 */

import { addOrcTusks, addSideEars } from './codex-voxel-appendages.js';
import { darken, hairColor, mixColor } from './codex-voxel-color.js';
import { box, noShadowBox, rotBox } from './codex-voxel-materials.js';
import { BODY_Y } from './codex-voxel-runtime.js';

// ─── Face features — 3D sculpted nose, eyebrows, mouth relief & layered ears

const _BROW_ANGLES = {
    fierce:     { ly: -0.035, ry: -0.035, lrz: -0.30, rrz:  0.30 },
    determined: { ly: -0.01,  ry: -0.01,  lrz: -0.12, rrz:  0.12 },
    curious:    { ly:  0.05,  ry: -0.01,  lrz:  0.14, rrz: -0.05 },
    smirk:      { ly: -0.01,  ry:  0.04,  lrz: -0.06, rrz: -0.14 },
    cheerful:   { ly:  0.02,  ry:  0.02,  lrz:  0.08, rrz: -0.08 },
    grin:       { ly:  0.035, ry:  0.035, lrz:  0.12, rrz: -0.12 },
    wink:       { ly:  0.04,  ry: -0.025, lrz:  0.15, rrz: -0.14 },
    stoic:      { ly:  0,     ry:  0,     lrz:  0,    rrz:  0    },
};

function _addBrows3D(g, c, expression, headW, headH) {
    const cfg = _BROW_ANGLES[expression] ?? _BROW_ANGLES.stoic;
    let browCol = darken(hairColor(c), 0.04);
    let bw = 0.22;
    let bh = 0.055;
    let bd = 0.05;
    if (c.bandit_mask) {
        browCol = '#eef2f6';
    } else if (c.species === 'orc') {
        browCol = darken(c.skin, 0.24);
        bw = 0.25; bh = 0.072; bd = 0.068;
    }
    const by = BODY_Y.HEAD + 0.25 * headH;
    const bx = 0.21 * headW;
    g.add(rotBox(noShadowBox(bw, bh, bd, browCol, -bx, by + cfg.ly, 0.522), [0, 0, cfg.lrz]));
    g.add(rotBox(noShadowBox(bw, bh, bd, browCol,  bx, by + cfg.ry, 0.522), [0, 0, cfg.rrz]));
}

function _addMouthRelief3D(g, c, expression, headW, headH) {
    const facial = (c.facial_hair ?? '').toLowerCase();
    if (facial && facial !== 'none' && facial !== 'stubble') return;
    const yMouth = BODY_Y.HEAD - 0.275 * headH;
    const lipShade = darken(c.skin, 0.12);

    if (expression === 'grin') {
        // Full-width 3D upper teeth matching the painted laugh width (zero dark [ ] brackets)
        g.add(noShadowBox(0.33 * headW, 0.050, 0.032, '#fcf8f0', 0, yMouth + 0.025, 0.514));
        g.add(noShadowBox(0.25 * headW, 0.024, 0.026, lipShade,  0, yMouth - 0.048, 0.514));
        return;
    }
    if (expression === 'cheerful') {
        // Sweet warm crescent smile — no giant tooth block
        g.add(noShadowBox(0.20 * headW, 0.024, 0.024, lipShade, 0, yMouth - 0.01, 0.514));
        return;
    }
    if (expression === 'wink') {
        const teeth = noShadowBox(0.27 * headW, 0.042, 0.030, '#fcf8f0', 0, yMouth + 0.02, 0.514);
        g.add(rotBox(teeth, [0, 0, -0.05]));
        g.add(noShadowBox(0.20 * headW, 0.022, 0.024, lipShade, 0, yMouth - 0.035, 0.514));
        return;
    }
    if (expression === 'fierce') {
        g.add(noShadowBox(0.33 * headW, 0.034, 0.032, '#f5efe4', 0, yMouth + 0.03, 0.514));
        g.add(noShadowBox(0.27 * headW, 0.026, 0.028, '#eae3d6', 0, yMouth - 0.03, 0.514));
        for (const side of [-1, 1]) {
            g.add(noShadowBox(0.042 * headW, 0.052, 0.036, '#fffbf2', side * 0.115 * headW, yMouth + 0.005, 0.520));
        }
        return;
    }
    g.add(noShadowBox(0.14 * headW, 0.028, 0.024, lipShade, 0, yMouth - 0.01, 0.514));
}

export function addFace(g, c, template, opts = {}) {
    const {
        tier = 'high',
        expression = 'smirk',
        bodyScale = { headW: 1, headH: 1 },
        species = '',
        earStyle = 'human',
        hasMuzzle = false,
        hasTusks = false,
    } = opts;
    const headW = bodyScale?.headW ?? 1;
    const headH = bodyScale?.headH ?? 1;

    _addBrows3D(g, c, expression, headW, headH);

    if (hasMuzzle) {
        const muzzleCol = c.zones?.face_mask ?? darken(c.skin, 0.07);
        const mouthZ = species === 'raccoon' ? 0.675 : 0.715;
        g.add(box(0.34, 0.08, 0.22, darken(muzzleCol, 0.08), 0, 2.23, 0.54));
        g.add(noShadowBox(0.22, 0.036, 0.032, darken(c.skin, 0.32), 0, 2.275, mouthZ));
        if (expression === 'grin' || expression === 'cheerful' || expression === 'fierce') {
            g.add(noShadowBox(0.045, 0.042, 0.03, '#f8f4ea', -0.08, 2.265, mouthZ + 0.003));
            g.add(noShadowBox(0.045, 0.042, 0.03, '#f8f4ea',  0.08, 2.265, mouthZ + 0.003));
        }
        if (hasTusks) addOrcTusks(g, headW, true);
        addSideEars(g, c, earStyle, headW, headH, tier);
        return;
    }

    // Protruding 3D voxel nose (non-shadow-casting to avoid mustache/lip stripes)
    const noseCol = mixColor(darken(c.skin, 0.05), '#e08878', species === 'orc' ? 0.05 : 0.14);
    const noseW = species === 'orc' ? 0.16 : 0.13;
    g.add(noShadowBox(noseW, 0.15, 0.08, noseCol, 0, BODY_Y.HEAD - 0.08 * headH, 0.525));

    if (tier !== 'minimum') {
        _addMouthRelief3D(g, c, expression, headW, headH);
    }
    if (hasTusks) addOrcTusks(g, headW, false);
    addSideEars(g, c, earStyle, headW, headH, tier);
}
