/**
 * @module codex-voxel-props
 * Handheld props: sword/dagger, staff/wand, shield, book, lantern and axe
 * builders, hand targeting; addVoxelProp() entry point.
 */

import { SIZE_SCALES, buildPixelPlane } from './codex-voxel-pixel-plane.js';
import { AXE_HEAD_GRID, BATTLEAXE_HEAD_GRID, DAGGER_BLADE_GRID, SHIELD_CREST_GRID, SWORD_BLADE_GRID } from './codex-voxel-prop-grids.js';

/** @typedef {import('./codex-voxel-pixel-plane.js').VoxelCtx} VoxelCtx */
/** @typedef {import('./codex-voxel-pixel-plane.js').VoxelAcc} VoxelAcc */
/** @typedef {import('./codex-voxel-pixel-plane.js').VoxelColors} VoxelColors */
/** @typedef {import('./codex-voxel-pixel-plane.js').VoxelLimbs} VoxelLimbs */

// ─── Handheld prop builders ─────────────────────────────────────────────────

const _LEFT_DEFAULT_PROPS = new Set(['shield', 'buckler', 'book', 'tome', 'grimoire', 'codex', 'lantern', 'lamp']);

/**
 * Determine target limb pivot and side sign (`-1` left, `+1` right) for a prop.
 * @param {VoxelLimbs} limbs
 * @param {string} type
 * @param {string} pos
 * @returns {{ arm: any, side: number }|null}
 */
function _resolvePropTarget(limbs, type, pos) {
    let useLeft = _LEFT_DEFAULT_PROPS.has(type);
    if (pos === 'left_hand') useLeft = true;
    else if (pos === 'right_hand') useLeft = false;

    const arm = useLeft ? limbs?.armL : limbs?.armR;
    if (!arm) return null;
    return { arm, side: useLeft ? -1 : 1 };
}

/**
 * Build a sword or dagger prop (`buildPixelPlane` blade + crossguard + dark hilt).
 * @param {string} color
 * @param {number} side
 * @param {{ sc: number, isDagger: boolean, armW: number }} opts
 * @param {VoxelCtx} ctx
 * @returns {any}
 */
function _buildSwordProp(color, side, opts, ctx) {
    const { sc, isDagger, armW } = opts;
    const s = (isDagger ? 0.72 : 1.0) * sc;
    const prop = new ctx.THREE.Group();
    prop.position.set(side * 0.06, -1.05, 0.03 + armW * 0.44);
    prop.rotation.set(1.05, 0, side * -0.05);

    // Dark grip + pommel + accent crossguard
    prop.add(ctx.box(0.075 * s, 0.24 * s, 0.075 * s, '#261c1a', 0, -0.03 * s, 0));
    prop.add(ctx.box(0.11 * s, 0.07 * s, 0.11 * s, color, 0, -0.17 * s, 0));
    prop.add(ctx.box(0.11 * s, 0.08 * s, 0.34 * s, color, 0, 0.11 * s, 0));
    prop.add(ctx.box(0.09 * s, 0.10 * s, 0.06 * s, ctx.lighten(color, 0.18), 0, 0.11 * s, 0.19 * s));
    prop.add(ctx.box(0.09 * s, 0.10 * s, 0.06 * s, ctx.lighten(color, 0.18), 0, 0.11 * s, -0.19 * s));

    const grid = isDagger ? DAGGER_BLADE_GRID : SWORD_BLADE_GRID;
    const blade = buildPixelPlane(grid, {
        E: '#eef4fc',
        M: '#9ba9be',
        B: '#5c6678',
        F: color,
    }, {
        pixelSize: 0.056 * s,
        thickness: 0.05 * s,
        anchor: 'bottom',
        emissiveChars: 'F',
    }, ctx);
    blade.rotation.y = Math.PI * 0.5;
    blade.position.set(0, 0.146 * s, 0);
    prop.add(blade);

    return prop;
}

/**
 * Build a tall mage/paladin staff with ornate top cradle and glowing crystal orb.
 * @param {string} color
 * @param {number} side
 * @param {{ sc: number, armW: number }} opts
 * @param {VoxelCtx} ctx
 * @returns {any}
 */
function _buildStaffProp(color, side, opts, ctx) {
    const { sc, armW } = opts;
    const prop = new ctx.THREE.Group();
    prop.position.set(side * 0.06, -1.05, 0.03 + armW * 0.36);
    prop.rotation.set(0.14, 0, 0);

    const cradleMetal = ctx.mixColor(color, '#c8a030', 0.65);
    const darkMetal = ctx.darken(cradleMetal, 0.22);

    // Pole (h = 2.92) + ferrule + leather grip wrap inside hand
    prop.add(ctx.box(0.085, 2.92, 0.085, '#4b301b', 0, -0.01, 0));
    prop.add(ctx.box(0.11, 0.14, 0.11, darkMetal, 0, -1.48, 0));
    prop.add(ctx.box(0.11, 0.26, 0.11, '#2a1c14', 0, 0, 0));

    // Ornate top cradle + glowing crystal orb
    ctx.boxes(prop, cradleMetal, [
        [0.18 * sc, 0.09 * sc, 0.18 * sc, 0, 1.48, 0],
        [0.28 * sc, 0.07 * sc, 0.10 * sc, 0, 1.54, 0],
        [0.065 * sc, 0.26 * sc, 0.09 * sc, -0.14 * sc, 1.66, 0],
        [0.065 * sc, 0.26 * sc, 0.09 * sc, 0.14 * sc, 1.66, 0],
        [0.08 * sc, 0.07 * sc, 0.08 * sc, -0.10 * sc, 1.81, 0],
        [0.08 * sc, 0.07 * sc, 0.08 * sc, 0.10 * sc, 1.81, 0],
    ]);

    prop.add(ctx.glowBox(
        0.18 * sc,
        0.22 * sc,
        0.18 * sc,
        ctx.lighten(color, 0.16),
        0,
        1.68,
        0,
        { emissiveIntensity: 0.9 },
    ));
    prop.add(ctx.glowBox(
        0.09 * sc,
        0.09 * sc,
        0.09 * sc,
        ctx.lighten(color, 0.35),
        0,
        1.82,
        0,
        { emissiveIntensity: 1.0 },
    ));

    return prop;
}

/**
 * Build a layered stepped voxel crest shield mounted on the outer forearm.
 * @param {string} color
 * @param {number} side
 * @param {{ sc: number, armW: number }} opts
 * @param {VoxelCtx} ctx
 * @returns {any}
 */
function _buildShieldProp(color, side, opts, ctx) {
    const { sc, armW } = opts;
    const prop = new ctx.THREE.Group();
    prop.position.set(side * (armW * 0.5 + 0.07), -0.78, 0.10);
    // Orient shield face outward away from the arm and angled slightly toward the viewer
    prop.rotation.set(0, side * Math.PI * 0.42, 0);

    const rimColor = ctx.lighten(color, 0.22);
    const shieldPlane = buildPixelPlane(SHIELD_CREST_GRID, {
        R: rimColor,
        C: color,
        B: ctx.darken(color, 0.18),
        G: ctx.lighten(color, 0.34),
    }, {
        pixelSize: 0.068 * sc,
        thickness: 0.055 * sc,
        anchor: 'center',
        emissiveChars: 'G',
    }, ctx);
    prop.add(shieldPlane);

    // Raised stepped center boss + forearm strap bracket
    prop.add(ctx.box(0.14 * sc, 0.14 * sc, 0.05 * sc, rimColor, 0, 0.04 * sc, 0.045 * sc));
    prop.add(ctx.box(0.12 * sc, 0.24 * sc, 0.06 * sc, '#3c281c', 0, 0, -0.045 * sc));

    return prop;
}

/**
 * Build a clasped/open leather codex tome with gold trim & cream pages.
 * @param {string} color
 * @param {number} side
 * @param {{ sc: number, armW: number }} opts
 * @param {VoxelCtx} ctx
 * @returns {any}
 */
function _buildBookProp(color, side, opts, ctx) {
    const { sc, armW } = opts;
    const prop = new ctx.THREE.Group();
    prop.position.set(side * 0.04, -0.96, 0.08 + armW * 0.45);
    prop.rotation.set(-0.52, side * -0.25, side * 0.14);

    const coverDark = ctx.darken(color, 0.24);
    const goldTrim = '#d8a830';
    const pages = '#f2e8cf';

    // Leather spine + upper/lower covers + overlapping page block (zero coplanar faces)
    prop.add(ctx.box(0.08 * sc, 0.172 * sc, 0.45 * sc, coverDark, -0.14 * sc, 0, 0));
    prop.add(ctx.box(0.28 * sc, 0.04 * sc, 0.44 * sc, color, 0.03 * sc, -0.06 * sc, 0));
    prop.add(ctx.box(0.28 * sc, 0.04 * sc, 0.44 * sc, color, 0.03 * sc, 0.06 * sc, 0));
    prop.add(ctx.box(0.26 * sc, 0.084 * sc, 0.38 * sc, pages, 0.03 * sc, 0, 0));

    // Gold clasp & cover emblem
    prop.add(ctx.box(0.05 * sc, 0.10 * sc, 0.10 * sc, goldTrim, 0.17 * sc, 0, 0));
    prop.add(ctx.box(0.12 * sc, 0.025 * sc, 0.16 * sc, goldTrim, 0.01 * sc, 0.085 * sc, 0));

    return prop;
}

/**
 * Build a hanging iron/brass lantern with a glowing warm ember core.
 * @param {string} color
 * @param {number} side
 * @param {{ sc: number, armW: number }} opts
 * @param {VoxelCtx} ctx
 * @returns {any}
 */
function _buildLanternProp(color, side, opts, ctx) {
    const { sc, armW } = opts;
    const prop = new ctx.THREE.Group();
    prop.position.set(side * 0.06, -1.04, 0.09 + armW * 0.45);

    const frame = ctx.mixColor(color, '#2c2c34', 0.6);
    const frameCap = ctx.darken(frame, 0.15);

    // Handle bar + top suspension ring + stepped lantern roof + base
    ctx.boxes(prop, frame, [
        [0.05 * sc, 0.05 * sc, 0.18 * sc, 0, 0, -0.06 * sc],
        [0.09 * sc, 0.08 * sc, 0.09 * sc, 0, -0.03 * sc, 0],
        [0.24 * sc, 0.05 * sc, 0.24 * sc, 0, -0.39 * sc, 0],
        [0.08 * sc, 0.05 * sc, 0.08 * sc, 0, -0.438 * sc, 0],
    ]);
    ctx.boxes(prop, frameCap, [
        [0.26 * sc, 0.06 * sc, 0.26 * sc, 0, -0.09 * sc, 0],
        [0.16 * sc, 0.05 * sc, 0.16 * sc, 0, -0.05 * sc, 0],
    ]);

    // 4 corner cage struts framing the ember core without coplanar overlap
    const off = 0.095 * sc;
    ctx.boxes(prop, frame, [
        [0.035 * sc, 0.26 * sc, 0.035 * sc, -off, -0.24 * sc, -off],
        [0.035 * sc, 0.26 * sc, 0.035 * sc, off, -0.24 * sc, -off],
        [0.035 * sc, 0.26 * sc, 0.035 * sc, -off, -0.24 * sc, off],
        [0.035 * sc, 0.26 * sc, 0.035 * sc, off, -0.24 * sc, off],
    ]);

    // Glowing warm ember core
    prop.add(ctx.glowBox(
        0.15 * sc,
        0.23 * sc,
        0.15 * sc,
        '#ff9d2e',
        0,
        -0.24 * sc,
        0,
        { emissiveIntensity: 0.95 },
    ));

    return prop;
}

/**
 * Build a lumberjack woodaxe/hatchet or double-bit battleaxe with a stout
 * beveled oak handle, dark leather grip wrap, and pixel-plane steel axe head.
 * @param {string} color
 * @param {number} side
 * @param {{ sc: number, armW: number, isDouble?: boolean }} opts
 * @param {VoxelCtx} ctx
 * @returns {any}
 */
function _buildAxeProp(color, side, opts, ctx) {
    const { sc, armW, isDouble = false } = opts;
    const prop = new ctx.THREE.Group();
    prop.position.set(side * 0.06, -1.05, 0.03 + armW * 0.44);
    prop.rotation.set(1.05, 0, side * -0.05);

    const oak = '#6a4220';
    const oakLight = ctx.lighten(oak, 0.08);
    const oakDark = ctx.darken(oak, 0.14);

    // Stout beveled oak shaft, upper neck shoulder, top cap, leather grip, and pommel
    prop.add(ctx.box(0.082 * sc, 1.24 * sc, 0.088 * sc, oak, 0, 0.30 * sc, 0));
    prop.add(ctx.box(0.098 * sc, 0.18 * sc, 0.104 * sc, oakLight, 0, 0.68 * sc, 0));
    prop.add(ctx.box(0.092 * sc, 0.07 * sc, 0.098 * sc, oakDark, 0, 0.945 * sc, 0));
    prop.add(ctx.box(0.104 * sc, 0.24 * sc, 0.11 * sc, '#2a1c14', 0, -0.06 * sc, 0));
    prop.add(ctx.box(0.114 * sc, 0.075 * sc, 0.12 * sc, oakDark, 0, -0.35 * sc, 0));
    prop.add(ctx.box(0.072 * sc, 0.05 * sc, 0.076 * sc, color, 0, -0.405 * sc, 0));

    // Pixel-plane single-or-double steel axe head + 3D forged socket cheek plate
    const pixelSize = 0.056 * sc;
    const grid = isDouble ? BATTLEAXE_HEAD_GRID : AXE_HEAD_GRID;
    const palette = {
        E: '#eef4fc',
        M: '#b4c0d2',
        B: '#6c788a',
        D: '#3d4552',
        F: isDouble ? color : '#525c6c',
    };
    const head = buildPixelPlane(grid, palette, {
        pixelSize,
        thickness: 0.115 * sc,
        anchor: 'center',
        emissiveChars: isDouble ? 'F' : '',
    }, ctx);
    head.rotation.y = -Math.PI * 0.5;
    head.position.set(0, isDouble ? 0.70 * sc : 0.67 * sc, isDouble ? 0 : 3 * pixelSize);
    prop.add(head);

    prop.add(ctx.box(0.134 * sc, 0.22 * sc, 0.132 * sc, '#465060', 0, 0.705 * sc, isDouble ? 0 : 0.015 * sc));
    return prop;
}

/**
 * Dispatch handheld prop construction by normalized prop type.
 * @param {string} type
 * @param {string} color
 * @param {number} side
 * @param {{ sc: number, armW: number }} opts
 * @param {VoxelCtx} ctx
 * @returns {any|null}
 */
function _createPropByType(type, color, side, opts, ctx) {
    const { sc, armW } = opts;
    if (type === 'sword' || type === 'blade' || type === 'katana' || type === 'greatsword') {
        return _buildSwordProp(color, side, { sc: type === 'greatsword' ? sc * 1.15 : sc, isDagger: false, armW }, ctx);
    }
    if (type === 'dagger' || type === 'knife') {
        return _buildSwordProp(color, side, { sc, isDagger: true, armW }, ctx);
    }
    if (type === 'axe' || type === 'woodaxe' || type === 'hatchet') {
        return _buildAxeProp(color, side, { sc: type === 'hatchet' ? sc * 0.8 : sc, armW, isDouble: false }, ctx);
    }
    if (type === 'battleaxe') {
        return _buildAxeProp(color, side, { sc: sc * 1.12, armW, isDouble: true }, ctx);
    }
    if (type === 'staff' || type === 'wand' || type === 'scepter' || type === 'rod') {
        return _buildStaffProp(color, side, { sc, armW }, ctx);
    }
    if (type === 'shield' || type === 'buckler') {
        return _buildShieldProp(color, side, { sc, armW }, ctx);
    }
    if (type === 'book' || type === 'tome' || type === 'grimoire' || type === 'codex') {
        return _buildBookProp(color, side, { sc, armW }, ctx);
    }
    if (type === 'lantern' || type === 'lamp') {
        return _buildLanternProp(color, side, { sc, armW }, ctx);
    }
    return null;
}

/**
 * Attach a handheld voxel/pixel-plane prop to `limbs.armL` or `limbs.armR`.
 * Supports `sword`, `dagger`, `axe` (`woodaxe`/`hatchet`/`battleaxe`), `staff`,
 * `shield`, `book`, and `lantern`.
 *
 * @param {VoxelLimbs} limbs - `{ armL, armR }` pivot groups.
 * @param {VoxelAcc|string} acc - Prop accessory spec.
 * @param {VoxelColors} colors - Character palette.
 * @param {VoxelCtx} ctx
 * @returns {any|null} Created prop `THREE.Group`, or `null` if unknown/missing arm.
 */
export function addVoxelProp(limbs, acc, colors, ctx) {
    const accObj = typeof acc === 'object' && acc !== null ? acc : null;
    const rawType = typeof acc === 'string' ? acc : (accObj?.type || accObj?.style || '');
    const type = rawType.toLowerCase();
    const color = accObj?.color || colors?.accent || '#c8a030';
    const pos = accObj?.position || '';
    const sc = SIZE_SCALES[accObj?.size ?? 'medium'] ?? 1.0;
    const armW = ctx.armW ?? ctx.bodyScale?.armW ?? 0.5;

    const target = _resolvePropTarget(limbs, type, pos);
    if (!target) return null;

    const prop = _createPropByType(type, color, target.side, { sc, armW }, ctx);
    if (!prop) return null;
    target.arm.add(prop);
    return prop;
}
