/**
 * @module codex-voxel-wearables
 * Worn accessory meshes: glasses, hat, witch hat, crown, halo, scarf, cape,
 * necklace, shoulder pads, chest armour plate and gloves.
 */

import { darken, lighten } from './codex-voxel-color.js';
import { box, boxes, glowBox, rotBox } from './codex-voxel-materials.js';
import { BODY_Y, THREE, rig } from './codex-voxel-runtime.js';

// ─── Accessories ──────────────────────────────────────────────────────────

export function addGlasses(group, color) {
    const hw = rig.bodyScale.headW ?? 1;
    const gx = 0.21 * hw;
    boxes(group, color, [
        [0.28, 0.18, 0.06, -gx, 2.72, 0.51],
        [0.28, 0.18, 0.06,  gx, 2.72, 0.51],
        [0.14 * hw, 0.05, 0.05, 0, 2.72, 0.51],
    ]);
}

export function addHat(group, c, sc) {
    const hw = rig.bodyScale.headW ?? 1;
    const hy = BODY_Y.HEAD + 0.71 * (rig.bodyScale.headH ?? 1);
    boxes(group, c.hair, [
        [1.14 * sc * hw, 0.14,      1.14 * sc, 0, hy,        0],
        [0.86 * sc * hw, 0.52 * sc, 0.86 * sc, 0, hy + 0.29, 0],
    ]);
}

export function addCrown(group, color, sc) {
    const hw = rig.bodyScale.headW ?? 1;
    const cy = BODY_Y.HEAD + 0.71 * (rig.bodyScale.headH ?? 1);
    boxes(group, color, [
        [0.98 * sc * hw, 0.12,      0.98 * sc,  0,         cy,        0],
        [0.14,           0.28 * sc, 0.14,      -0.32 * hw, cy + 0.14, 0],
        [0.14,           0.36 * sc, 0.14,       0,         cy + 0.18, 0],
        [0.14,           0.28 * sc, 0.14,       0.32 * hw, cy + 0.14, 0],
    ]);
}

export function addHalo(group, color, sc) {
    const r = 0.54 * sc;
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        group.add(glowBox(0.18, 0.08, 0.18, color, Math.sin(a) * r, 3.70, Math.cos(a) * r, { intensity: 1.3 }));
    }
}

export function addScarf(group, color, sc) {
    const dark = darken(color, 0.08);
    const fz   = rig.bodyScale.bz * 0.5 + 0.06;
    boxes(group, color, [
        [0.88, 0.26 * sc, 0.32,  0,    2.12,  0.24, [0.05,  0.1,  0.04]],
        [0.88, 0.28 * sc, 0.3,   0,    2.15, -0.24, [-0.04, -0.08, 0  ]],
        [0.3,  0.26 * sc, 0.6,  -0.38, 2.12,  0,    [0,     0.09, 0.05]],
        [0.3,  0.24 * sc, 0.6,   0.38, 2.14,  0,    [0,    -0.07, -0.04]],
    ]);
    boxes(group, color, [
        [0.27, 0.44 * sc, 0.14, -0.13, 1.76, fz,        [0.07, 0, 0.13]],
        [0.23, 0.32 * sc, 0.12, -0.15, 1.16, fz + 0.05, [0.05, 0, 0.16]],
    ]);
    boxes(group, dark, [
        [0.25, 0.4 * sc, 0.13, -0.2, 1.45, fz + 0.03, [0.09, 0, -0.11]],
    ]);
}

export function addCape(group, color, sc) {
    group.add(box(0.95 * sc, 1.35 * sc, 0.1, color, 0, 1.3, -(rig.bodyScale.bz * 0.5 + 0.1)));
}

export function addNecklace(group, color) {
    const fz = rig.bodyScale.bz * 0.5 + 0.05;
    group.add(box(0.72, 0.04, 0.04, lighten(color, 0.15), 0, 2,    fz));
    group.add(box(0.14, 0.14, 0.06, color,                 0, 1.87, fz));
}

export function addShoulderPad(color, sc, pos) {
    const pads = [];
    if (pos !== 'right_shoulder' && rig.limbs.armL) pads.push({ arm: rig.limbs.armL, side: -1 });
    if (pos !== 'left_shoulder'  && rig.limbs.armR) pads.push({ arm: rig.limbs.armR, side: 1 });
    pads.forEach(({ arm, side }) => {
        arm.add(box(0.58 * sc, 0.22, 0.60 * sc, color,                side * 0.04,  0.02, 0));
        arm.add(box(0.52 * sc, 0.12, 0.54 * sc, lighten(color, 0.1), side * 0.04, -0.14, 0));
    });
}

export function addArmorChest(group, color, sc) {
    const fz = rig.bodyScale.bz * 0.5 + 0.05;
    group.add(box(0.8  * sc, 0.9  * sc, 0.08, color,                 0, 1.5,  fz));
    group.add(box(0.35 * sc, 0.35 * sc, 0.06, lighten(color, 0.15), 0, 1.72, fz + 0.04));
}

export function addGloves(color, pos) {
    const aw = rig.bodyScale.armW ?? 0.50;
    const targets = [];
    if (pos !== 'right_hand' && rig.limbs.armL) targets.push({ arm: rig.limbs.armL, side: -1 });
    if (pos !== 'left_hand'  && rig.limbs.armR) targets.push({ arm: rig.limbs.armR, side: 1 });
    targets.forEach(({ arm, side }) => {
        const glove = box(aw, 0.34, aw, color, side * 0.06, -1.05, 0.03);
        glove.rotation.set(0.05, -side * 0.07, -side * 0.05);
        arm.add(glove);
        arm.add(box(aw + 0.04, 0.12, aw + 0.04, lighten(color, 0.12), 0, -0.84, 0));
    });
}

// ─── Witch hat ────────────────────────────────────────────────────────────

/**
 * Head-group-space bounding boxes of every hair/hood mesh in the hair wrap.
 * @param {any} headGroup
 * @returns {Array<{ obj: any, min: any, max: any }>}
 */
function _hairBoxes(headGroup) {
    const wrap = headGroup.children?.find(ch => ch.userData?.codexHair);
    if (!wrap) return [];
    headGroup.updateMatrixWorld(true);
    const toLocal = new THREE.Matrix4().copy(headGroup.matrixWorld).invert();
    /** @type {Array<{ obj: any, min: any, max: any }>} */
    const out = [];
    wrap.traverse(obj => {
        if (!obj.isMesh || !obj.visible) return;
        const bb = new THREE.Box3().setFromObject(obj).applyMatrix4(toLocal);
        out.push({ obj, min: bb.min, max: bb.max });
    });
    return out;
}

/**
 * Hide the hair/hood boxes the witch hat covers and return the brim height.
 * Boxes rising off the scalp inside the brim footprint are hidden (the cone
 * replaces them); the brim then rests on the tallest broad piece left (hood
 * cap, hair dome) so the hat sits ON the hair rather than floating.
 * @param {any} headGroup
 * @param {number} headTop
 * @param {number} brimHalf
 * @returns {number}
 */
function _trimHairUnderHat(headGroup, headTop, brimHalf) {
    let brim = headTop + 0.05;
    const under = _hairBoxes(headGroup).filter(b => {
        const cx = (b.min.x + b.max.x) * 0.5;
        const cz = (b.min.z + b.max.z) * 0.5;
        return Math.abs(cx) <= brimHalf && Math.abs(cz) <= brimHalf && b.max.y > headTop;
    });
    for (const b of under) {
        const cy = (b.min.y + b.max.y) * 0.5;
        const onScalp = b.min.y > headTop - 0.08 && b.max.y > headTop + 0.17;
        if (onScalp || cy > headTop + 0.12) {
            b.obj.visible = false;
            continue;
        }
        const broad = (b.max.x - b.min.x) * (b.max.z - b.min.z) >= 0.05;
        if (broad) brim = Math.max(brim, b.max.y);
    }
    brim = Math.min(brim, headTop + 0.24);
    for (const b of under) {
        if (b.obj.visible && b.max.y > brim + 0.12) b.obj.visible = false;
    }
    return brim;
}

/**
 * Pick the hat band colour: the character accent unless it is too close to
 * the hat colour, then a warm gold.
 * @param {string} hatCol
 * @param {Record<string, any>} c
 * @returns {string}
 */
function _hatBandColor(hatCol, c) {
    const lum = hex => {
        const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16);
        return Number.isNaN(n) ? 0.5 : (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    };
    const accent = c?.accent;
    if (accent && Math.abs(lum(accent) - lum(hatCol)) > 0.18) return accent;
    return '#c89a3a';
}

/**
 * Minimalist 3-piece tilted low-poly cone that bends back cleanly toward a
 * crooked tip (replaces stacked pancake slabs).
 * @param {any} group
 * @param {{ col: string, brimY: number, hw: number, sc: number }} o
 */
function _addWitchCone(group, o) {
    const { col, brimY, hw, sc } = o;
    const light = lighten(col, 0.06);
    group.add(rotBox(box(0.74 * sc * hw, 0.44 * sc, 0.74 * sc, col, 0, brimY + 0.28 * sc, -0.02 * sc), [-0.10, 0, 0.03]));
    group.add(rotBox(box(0.46 * sc * hw, 0.40 * sc, 0.46 * sc, light, 0.02 * sc, brimY + 0.64 * sc, -0.10 * sc), [-0.28, 0, 0.07]));
    group.add(rotBox(box(0.22 * sc * hw, 0.32 * sc, 0.24 * sc, col, 0.05 * sc, brimY + 0.92 * sc, -0.26 * sc), [-0.68, 0, 0.14]));
}

/**
 * Witch hat: crisp wide brim, accent band (+ buckle), minimalist 3-piece bent cone.
 * Sits on top of the hair or hood and hides the hair it covers.
 * @param {any} group  Head group.
 * @param {string} color
 * @param {number} sc
 * @param {Record<string, any>} c
 * @param {string} tier
 */
export function addWitchHat(group, color, sc, c, tier) {
    const hw = rig.bodyScale.headW ?? 1;
    const hh = rig.bodyScale.headH ?? 1;
    const col = color || '#2a2238';
    const headTop = BODY_Y.HEAD + 0.5 * hh;
    const brimY = _trimHairUnderHat(group, headTop, 0.78 * sc * hw);
    const brimCol = darken(col, 0.06);

    group.add(box(1.54 * sc * hw, 0.07, 1.54 * sc, brimCol, 0, brimY + 0.035, 0));
    group.add(box(1.18 * sc * hw, 0.05, 1.18 * sc, col, 0, brimY + 0.085, 0));
    _addWitchCone(group, { col, brimY, hw, sc });

    const bandCol = _hatBandColor(col, c);
    const bandW = 0.86 * sc + 0.03;
    group.add(box(bandW * hw, 0.11, bandW, bandCol, 0, brimY + 0.16, 0));
    if (tier !== 'minimum') {
        boxes(group, lighten(bandCol, 0.25), [
            [0.15, 0.13, 0.03, 0, brimY + 0.16, bandW * 0.5 + 0.012],
        ]);
        group.add(box(0.07, 0.06, 0.03, darken(bandCol, 0.3), 0, brimY + 0.16, bandW * 0.5 + 0.03));
    }
}
