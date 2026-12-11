/**
 * @module codex-voxel-appendages
 * Body appendages: side ears (human / elf / orc), top anthro ears (lion /
 * raccoon / cat), orc tusks, horns, antlers and tails (ringed, lion, demon,
 * bob, fluffy).
 */

import { darken, lighten, mixColor } from './codex-voxel-color.js';
import { box, boxes, noShadowBox, rotBox } from './codex-voxel-materials.js';
import { BODY_Y, THREE } from './codex-voxel-runtime.js';

// ─── Ears ─────────────────────────────────────────────────────────────────

export function defaultEarStyle(species, template) {
    if (species === 'orc') return 'orc';
    if (species === 'elf') return 'elf';
    if (species === 'lion') return 'lion';
    if (species === 'raccoon') return 'raccoon';
    if (template === 'anthro_biped') return 'anthro';
    return 'human';
}

export function addTopAnthroEars(g, c, earStyle) {
    if ((c.hair_style ?? '').toLowerCase() === 'hooded') return;
    const zones = c.zones ?? {};
    if (earStyle === 'lion') {
        const earInner = zones.ear_inner ?? lighten(c.skin, 0.22);
        for (const side of [-1, 1]) {
            g.add(rotBox(box(0.24, 0.22, 0.15, c.skin, side * 0.44, 3.36, 0.12), [0, 0, -side * 0.22]));
            g.add(rotBox(box(0.14, 0.13, 0.06, earInner, side * 0.44, 3.36, 0.175), [0, 0, -side * 0.22]));
        }
        return;
    }
    if (earStyle === 'raccoon') {
        const earInner = zones.ear_inner ?? '#3a3e48';
        for (const side of [-1, 1]) {
            g.add(rotBox(box(0.24, 0.24, 0.14, c.skin, side * 0.34, 3.24, -0.02), [0, 0, -side * 0.18]));
            g.add(rotBox(box(0.15, 0.16, 0.12, '#22242c', side * 0.38, 3.41, -0.02), [0, 0, -side * 0.18]));
            g.add(rotBox(box(0.10, 0.20, 0.10, '#eef2f6', side * 0.25, 3.28, 0.01), [0, 0, -side * 0.12]));
            g.add(rotBox(box(0.12, 0.16, 0.05, earInner, side * 0.34, 3.24, 0.04), [0, 0, -side * 0.18]));
        }
        return;
    }
    const earBase = c.hair || c.skin;
    const earInner = zones.ear_inner ?? lighten(earBase, 0.22);
    const cuffCol  = lighten(earBase, 0.10);
    for (const side of [-1, 1]) {
        g.add(rotBox(box(0.24, 0.36, 0.14, earBase, side * 0.32, 3.28, -0.05), [0, 0, -side * 0.14]));
        g.add(rotBox(box(0.14, 0.22, 0.12, earBase, side * 0.37, 3.55, -0.05), [0, 0, -side * 0.16]));
        g.add(rotBox(box(0.10, 0.18, 0.16, cuffCol, side * 0.43, 3.24, -0.03), [0, 0, -side * 0.26]));
        g.add(rotBox(box(0.12, 0.24, 0.055, earInner, side * 0.32, 3.27, 0.025), [0, 0, -side * 0.14]));
    }
}

export function addOrcTusks(g, headW, hasMuzzle) {
    const zPos = hasMuzzle ? 0.69 : 0.54;
    for (const side of [-1, 1]) {
        const tx = side * 0.16 * headW;
        g.add(rotBox(noShadowBox(0.065, 0.16, 0.065, '#f4ecd6', tx, 2.28, zPos), [0.18, 0, -side * 0.10]));
        g.add(rotBox(noShadowBox(0.045, 0.08, 0.045, '#fffaf0', tx - side * 0.01, 2.37, zPos + 0.02), [0.16, 0, -side * 0.12]));
    }
}

/**
 * Long pointed elf ears: a 4-segment blade angled up, out and back from the
 * side of the head, long enough to stick out past any hairstyle or hood.
 * Built in a pivot group so the inner-ear plate follows the ear's tilt.
 * @param {any} g
 * @param {{ earCol: string, innerCol: string, earY: number, headW: number, headH: number, tier: string }} o
 */
function _addElfEars(g, o) {
    const { earCol, innerCol, earY, headW, headH, tier } = o;
    const sc = 0.86 * headH;
    const segs = [
        [0.10, 0.30, 0.26, 0.040, 0.10,  0.00],
        [0.09, 0.24, 0.21, 0.050, 0.34, -0.05],
        [0.08, 0.20, 0.15, 0.055, 0.54, -0.10],
        [0.06, 0.15, 0.08, 0.060, 0.70, -0.15],
    ];
    const tipCol = lighten(earCol, 0.05);
    for (const side of [-1, 1]) {
        const ear = new THREE.Group();
        ear.position.set(side * (headW * 0.5 + 0.02), earY - 0.06, -0.02);
        ear.rotation.set(-0.10, -side * 0.45, -side * 0.62);
        ear.scale.setScalar(sc);
        const n = tier === 'minimum' ? 3 : segs.length;
        for (let i = 0; i < n; i++) {
            const [w, h, d, x, y, z] = segs[i];
            ear.add(box(w, h, d, i === n - 1 ? tipCol : earCol, side * x, y, z));
        }
        if (tier !== 'minimum') {
            ear.add(noShadowBox(0.03, 0.40, 0.12, innerCol, side * 0.095, 0.22, -0.02));
        }
        g.add(ear);
    }
}

export function addSideEars(g, c, earStyle, headW, headH, tier) {
    const earCol = darken(mixColor(c.skin, '#e09090', earStyle === 'orc' ? 0.12 : 0.3), 0.06);
    const innerCol = darken(earCol, 0.12);
    const earY = BODY_Y.HEAD - 0.03 * headH;

    if (earStyle === 'elf') {
        _addElfEars(g, { earCol, innerCol, earY, headW, headH, tier });
        return;
    }

    if (earStyle === 'orc') {
        const ex = headW * 0.5 + 0.05;
        for (const side of [-1, 1]) {
            g.add(rotBox(box(0.14, 0.18, 0.15, earCol, side * ex, earY + 0.01, 0), [0, 0, -side * 0.42]));
            g.add(rotBox(box(0.13, 0.09, 0.11, earCol, side * (ex + 0.09), earY + 0.07, -0.01), [0, 0, -side * 0.58]));
            if (tier !== 'minimum') {
                g.add(rotBox(box(0.06, 0.11, 0.07, innerCol, side * (ex + 0.01), earY + 0.01, 0.02), [0, 0, -side * 0.42]));
            }
        }
        return;
    }

    if (earStyle !== 'human') return;
    const earX = headW * 0.5 + 0.03;
    boxes(g, earCol, [
        [0.08, 0.22, 0.20, -earX, earY, 0],
        [0.08, 0.22, 0.20,  earX, earY, 0],
    ]);
    if (tier !== 'minimum') {
        const cupX = headW * 0.5 + 0.056;
        boxes(g, innerCol, [
            [0.045, 0.13, 0.11, -cupX, earY, 0.015],
            [0.045, 0.13, 0.11,  cupX, earY, 0.015],
        ]);
    }
}

export function addHorns(group, color, sc) {
    boxes(group, color, [
        [0.18, 0.55 * sc, 0.18, -0.28, 3.45, 0],
        [0.18, 0.55 * sc, 0.18,  0.28, 3.45, 0],
    ]);
}

export function addAntlers(group, color, sc = 1) {
    const col = color || '#7a5018';
    const dark = darken(col, 0.15);
    boxes(group, col, [
        [0.15*sc, 0.5*sc,  0.12*sc, -0.3,       3.28, 0.05],
        [0.13*sc, 0.38*sc, 0.1*sc,  -0.48*sc,   3.68, 0.04],
        [0.72*sc, 0.16*sc, 0.1*sc,  -0.82*sc,   3.92, 0.04],
        [0.12*sc, 0.3*sc,  0.08*sc, -0.5*sc,    4,    0.04],
        [0.12*sc, 0.38*sc, 0.08*sc, -0.74*sc,   4,    0.04],
        [0.12*sc, 0.42*sc, 0.08*sc, -0.98*sc,   4,    0.04],
        [0.1*sc,  0.26*sc, 0.08*sc, -1.16*sc,   3.95, 0.04],
        [0.1*sc,  0.22*sc, 0.08*sc, -0.32*sc,   3.72, 0.05],
    ]);
    boxes(group, dark, [
        [0.15*sc, 0.5*sc,  0.12*sc,  0.3,       3.28, 0.05],
        [0.13*sc, 0.38*sc, 0.1*sc,   0.48*sc,   3.68, 0.04],
        [0.72*sc, 0.16*sc, 0.1*sc,   0.82*sc,   3.92, 0.04],
        [0.12*sc, 0.3*sc,  0.08*sc,  0.5*sc,    4,    0.04],
        [0.12*sc, 0.38*sc, 0.08*sc,  0.74*sc,   4,    0.04],
        [0.12*sc, 0.42*sc, 0.08*sc,  0.98*sc,   4,    0.04],
        [0.1*sc,  0.26*sc, 0.08*sc,  1.16*sc,   3.95, 0.04],
        [0.1*sc,  0.22*sc, 0.08*sc,  0.32*sc,   3.72, 0.05],
    ]);
}

export function addTail(group, color, sc = 1, style = '', species = '') {
    const st = String(style || '').toLowerCase();
    const sp = String(species || '').toLowerCase();
    const base = color || '#747c88';
    const light = lighten(base, 0.28);

    if (sp === 'raccoon' || st === 'ringed') {
        // 5-ringed striped raccoon tail curving backward
        const dark = '#22242c';
        const band = lighten(base, 0.14);
        const segs = [
            [0.24, 0.22, 0.24, 0, 0.74, -0.54, band, [0.35, 0, 0]],
            [0.26, 0.22, 0.26, 0, 0.58, -0.70, dark, [0.55, 0, 0]],
            [0.27, 0.22, 0.27, 0, 0.42, -0.88, band, [0.75, 0, 0]],
            [0.25, 0.22, 0.25, 0, 0.32, -1.07, dark, [0.95, 0, 0]],
            [0.20, 0.22, 0.20, 0, 0.27, -1.25, band, [1.10, 0, 0]],
            [0.16, 0.16, 0.18, 0, 0.24, -1.40, dark, [1.15, 0, 0]],
        ];
        segs.forEach(([w, h, d, x, y, z, col, rot]) => group.add(rotBox(box(w, h, d, col, x, y, z), rot)));
        return;
    }

    if (sp === 'lion' || st === 'lion' || st === 'tufted') {
        const tuftCol = sp === 'lion' ? '#6e2e10' : darken(base, 0.35);
        group.add(rotBox(box(0.11, 0.44, 0.11, base, 0, 0.66, -0.52), [0.42, 0, 0]));
        group.add(rotBox(box(0.10, 0.42, 0.10, base, 0, 0.34, -0.72), [0.78, 0, 0]));
        group.add(rotBox(box(0.22, 0.24, 0.22, tuftCol, 0, 0.14, -0.94), [0.92, 0, 0]));
        return;
    }

    if (st === 'demon' || st === 'spade' || st === 'devil') {
        const tipCol = lighten(base, 0.14);
        group.add(rotBox(box(0.09, 0.48, 0.09, base, 0, 0.66, -0.52), [0.48, 0, 0]));
        group.add(rotBox(box(0.08, 0.48, 0.08, base, 0, 0.38, -0.78), [0.95, 0, 0]));
        group.add(rotBox(box(0.22, 0.22, 0.08, tipCol, 0, 0.30, -1.04), [Math.PI * 0.25, 0, Math.PI * 0.25]));
        return;
    }

    if (st === 'bob' || (st !== 'fluffy' && sc < 0.85)) {
        // Short fluffy bob-puff tail
        boxes(group, light, [
            [0.3,  0.22, 0.16, 0, 0.7,  -0.52],
            [0.22, 0.14, 0.12, 0, 0.88, -0.5 ],
        ]);
        boxes(group, base, [
            [0.18, 0.18, 0.12, 0, 0.72, -0.55],
        ]);
        return;
    }

    if (st !== 'fluffy' && sc < 1.2) {
        // Medium — round fluffy tail (cat/fox mid-length)
        boxes(group, base, [
            [0.22, 0.55, 0.2,  0, 0.7,  -0.52],
            [0.18, 0.38, 0.16, 0, 0.25, -0.72],
        ]);
        boxes(group, light, [
            [0.16, 0.45, 0.12, 0, 0.68, -0.56],
        ]);
        return;
    }

    // Large — long bushy tail (wolf/fox), sweeps down and back
    boxes(group, base, [
        [0.24, 0.7,  0.22, 0,  0.75, -0.52],
        [0.2,  0.55, 0.18, 0,  0.22, -0.8 ],
        [0.16, 0.38, 0.14, 0, -0.18, -0.94],
    ]);
    boxes(group, light, [
        [0.14, 0.55, 0.1,  0, 0.72, -0.56],
        [0.12, 0.38, 0.08, 0, 0.2,  -0.83],
    ]);
}
