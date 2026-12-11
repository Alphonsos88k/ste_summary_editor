/**
 * @module codex-voxel-wings
 * Articulated voxel wings: valkyrie head plumes and angel / demon / fairy
 * back wings built from pixel grids; addVoxelWings() returns the wing pivots
 * for flap animation.
 */

import { SIZE_SCALES, buildPixelPlane } from './codex-voxel-pixel-plane.js';

/** @typedef {import('./codex-voxel-pixel-plane.js').VoxelCtx} VoxelCtx */
/** @typedef {import('./codex-voxel-pixel-plane.js').VoxelAcc} VoxelAcc */
/** @typedef {import('./codex-voxel-pixel-plane.js').VoxelColors} VoxelColors */

// ─── Pixel-art grids ────────────────────────────────────────────────────────

const _VALKYRIE_PLUME_GRID = [
    '......HHH',
    '....HHHHB',
    '...HHHBBB',
    '..HHBBBSS',
    '.HHBBBSS.',
    'HHBBBSS..',
    'HHBBBS...',
    'HBBBS....',
    'BBBS.....',
    'BBS......',
];

const _ANGEL_PRIMARY_GRID = [
    '......HHHHH.....',
    '....HHHHHHHHB...',
    '....HHHBBBBBBBBS',
    '..HHHHBBBBBBBBBS',
    'HHHHHBBBBBBBBBSS',
    'HHHBBBBBBBBBBS..',
    '.HHBBBBBBBBBBSS.',
    '.HHBBBBBBBBBS...',
    '..HBBBBBBBBBSS..',
    '..HBBBBBBBBS....',
    '...BBBBBBBBSS...',
    '...BBBBBBBS.....',
    '....BBBBBBSS....',
    '....BBBBBS......',
    '.....BBBSS......',
    '......SSS.......',
];

const _ANGEL_COVERT_GRID = [
    '....HHHHH...',
    '..HHHHHHHHB.',
    '.HHHHBBBBBBB',
    'HHHHBBBBBBBS',
    'HHBBBBBBBBSS',
    '.HBBBBBBSS..',
    '..BBBBSSS...',
    '...SSSS.....',
];

const _DEMON_MEMBRANE_GRID = [
    '.....BB........',
    '....BBBBBB.....',
    '....BRMMMMBBBB.',
    '..BBRRMMMMMMMBB',
    'BBRRMMMMMMMMMMR',
    'BRMMMMMRMMMMMR.',
    'RMMMMMRMMMMMD..',
    '.MMMMDRMMMMD...',
    '.MMMDD.RMMMD...',
    '.MMDD..RMMDD...',
    '..MD....RMD....',
    '..D......D.....',
];

const _FAIRY_WING_GRID = [
    '......OOOOO...',
    '....OOWWWWWOO.',
    '...OOWVVWWWEWO',
    '..OOWWVWWWWBWO',
    '.OOWWWVVVWWBBO',
    'OOWWWWVWWVVBB.',
    'OVVVWWVWWWWBO.',
    'OOWWVVWWWWOO..',
    '.OOWWVVWOO....',
    '.OOWWVWWBBO...',
    '..OOWVWWBBO...',
    '..OOWWWBEO....',
    '...OOBBBO.....',
    '....OOOO......',
];

// ─── Wing builders ──────────────────────────────────────────────────────────

/**
 * Compute accessory scale with tier caps.
 * @param {VoxelAcc|null} accObj
 * @param {string} tier
 * @returns {number}
 */
function _computeWingScale(accObj, tier) {
    const raw = SIZE_SCALES[accObj?.size ?? 'medium'] ?? 1.0;
    if (tier === 'minimum') return Math.min(raw, 0.8);
    if (tier === 'medium') return Math.min(raw, 1.0);
    return raw;
}

/**
 * Resolve horizontal anchor and mirror flag so a wing extends outward from shoulder.
 * @param {number} side - `-1` for left (`-X`), `+1` for right (`+X`).
 * @returns {{ anchor: 'left'|'right', mirrorX: boolean }}
 */
function _wingOrientation(side) {
    if (side < 0) return { anchor: 'right', mirrorX: true };
    return { anchor: 'left', mirrorX: false };
}

/**
 * Mount left/right valkyrie ear/helmet plumes on the sides of the head.
 * @param {any} group
 * @param {string} baseColor
 * @param {number} sc
 * @param {VoxelCtx} ctx
 */
function _addValkyriePlumes(group, baseColor, sc, ctx) {
    const palette = {
        H: ctx.lighten(baseColor, 0.18),
        B: baseColor,
        S: ctx.darken(baseColor, 0.16),
    };
    const headW = ctx.headW ?? ctx.bodyScale?.headW ?? 1;
    const headH = ctx.headH ?? ctx.bodyScale?.headH ?? 1;
    const headY = (ctx.Y?.HEAD ?? 2.65) + 0.25 * headH;
    const claspColor = ctx.lighten(baseColor, 0.22);

    for (const side of [-1, 1]) {
        const { anchor, mirrorX } = _wingOrientation(side);
        const plumePivot = new ctx.THREE.Group();
        plumePivot.position.set(side * (0.50 * headW + 0.03), headY, 0.02);

        const plume = buildPixelPlane(_VALKYRIE_PLUME_GRID, palette, {
            pixelSize: 0.052 * sc,
            thickness: 0.055 * sc,
            anchor,
            mirrorX,
        }, ctx);
        plumePivot.add(plume);

        // Small temple clasp tying the plume cleanly to the helmet/head side
        plumePivot.add(ctx.box(0.06 * sc, 0.14 * sc, 0.10 * sc, claspColor, side * -0.01 * sc, -0.14 * sc, 0));

        // Tilt slightly outward (rz = side * -0.18), upward, and backward (-Z)
        plumePivot.rotation.set(-0.04, side * 0.36, side * -0.18);
        group.add(plumePivot);
    }
}

/**
 * Attach an inner shoulder-blade strut anchoring a wing pivot forward into
 * skinny, medium, and fat torsos (`minZ <= -0.22`).
 * @param {any} pivot
 * @param {string} baseColor
 * @param {number} side
 * @param {number} sc
 * @param {VoxelCtx} ctx
 */
function _addShoulderBladeStrut(pivot, baseColor, side, sc, ctx) {
    pivot.add(ctx.box(0.10 * sc, 0.11 * sc, 0.32, ctx.darken(baseColor, 0.24), side * -0.02 * sc, 0.015 * sc, 0.152));
}

/**
 * Populate one side of an angel/feathered wing inside its pivot group.
 * @param {any} pivot
 * @param {{ side: number, baseColor: string, tier: string, sc: number }} spec
 * @param {VoxelCtx} ctx
 */
function _populateAngelWing(pivot, spec, ctx) {
    const { side, baseColor, tier, sc } = spec;
    const highlight = ctx.lighten(baseColor, 0.16);
    const tipShadow = ctx.darken(baseColor, 0.16);
    const palette = { H: highlight, B: baseColor, S: tipShadow };
    const { anchor, mirrorX } = _wingOrientation(side);

    _addShoulderBladeStrut(pivot, baseColor, side, sc, ctx);

    // Arched upper wing-crest / shoulder ridge in warm highlight (staggered Z to prevent coplanar faces)
    const crestSpecs = [
        [0.22 * sc, 0.11 * sc, 0.11 * sc, side * 0.12 * sc, 0.12 * sc, -0.042 * sc],
        [0.28 * sc, 0.12 * sc, 0.106 * sc, side * 0.34 * sc, 0.28 * sc, -0.038 * sc],
        [0.34 * sc, 0.12 * sc, 0.10 * sc, side * 0.62 * sc, 0.44 * sc, -0.040 * sc],
        [0.26 * sc, 0.10 * sc, 0.09 * sc, side * 0.88 * sc, 0.38 * sc, -0.036 * sc],
    ];
    ctx.boxes(pivot, highlight, crestSpecs);

    // Primary sculpted flight-feather pixel-plane (16x16 stepped tips)
    const primary = buildPixelPlane(_ANGEL_PRIMARY_GRID, palette, {
        pixelSize: 0.085 * sc,
        thickness: 0.075 * sc,
        anchor,
        mirrorX,
    }, ctx);
    primary.position.set(0, -0.10 * sc, -0.06 * sc);
    pivot.add(primary);

    // Second overlapping upper covert feather layer (+0.055 forward of primary) at medium/high tiers
    if (tier !== 'minimum') {
        const covert = buildPixelPlane(_ANGEL_COVERT_GRID, palette, {
            pixelSize: 0.085 * sc * 0.82,
            thickness: 0.06 * sc,
            anchor,
            mirrorX,
        }, ctx);
        covert.position.set(side * 0.03 * sc, 0.12 * sc, -0.005 * sc);
        pivot.add(covert);
    }
}

/**
 * Populate one side of a demon/bat wing inside its pivot group.
 * @param {any} pivot
 * @param {{ side: number, baseColor: string, tier: string, sc: number }} spec
 * @param {VoxelCtx} ctx
 */
function _populateDemonWing(pivot, spec, ctx) {
    const { side, baseColor, tier, sc } = spec;
    const boneHighlight = ctx.lighten(baseColor, 0.18);
    const boneDark = ctx.darken(baseColor, 0.22);
    const membrane = ctx.darken(baseColor, 0.10);
    const membraneShade = ctx.mixColor(baseColor, '#140812', 0.38);
    const { anchor, mirrorX } = _wingOrientation(side);

    _addShoulderBladeStrut(pivot, baseColor, side, sc, ctx);

    // Arched 3D leading bone struts + elbow horn spur (staggered Z to prevent coplanar faces)
    ctx.boxes(pivot, boneDark, [
        [0.26 * sc, 0.10 * sc, 0.10 * sc, side * 0.12 * sc, 0.08 * sc, -0.022 * sc],
        [0.34 * sc, 0.10 * sc, 0.098 * sc, side * 0.36 * sc, 0.28 * sc, -0.018 * sc],
        [0.44 * sc, 0.09 * sc, 0.09 * sc, side * 0.72 * sc, 0.30 * sc, -0.020 * sc],
        [0.24 * sc, 0.08 * sc, 0.08 * sc, side * 1.06 * sc, 0.22 * sc, -0.016 * sc],
    ]);
    // Elbow claw spur pointing up from wing arch
    pivot.add(ctx.box(0.08 * sc, 0.18 * sc, 0.076 * sc, boneHighlight, side * 0.46 * sc, 0.46 * sc, -0.022 * sc));

    if (tier !== 'minimum') {
        // Secondary finger rib struts angled through membrane
        pivot.add(ctx.rotBox(
            ctx.box(0.07 * sc, 0.56 * sc, 0.08 * sc, boneDark, side * 0.58 * sc, -0.06 * sc, -0.02 * sc),
            [0, 0, side * -0.26],
        ));
    }

    const membranePlane = buildPixelPlane(_DEMON_MEMBRANE_GRID, {
        B: boneHighlight,
        R: boneDark,
        M: membrane,
        D: membraneShade,
    }, {
        pixelSize: 0.085 * sc,
        thickness: 0.055 * sc,
        anchor,
        mirrorX,
    }, ctx);
    membranePlane.position.set(0, -0.048 * sc, -0.02 * sc);
    pivot.add(membranePlane);
}

/**
 * Populate one side of a fairy/energy wing inside its pivot group.
 * @param {any} pivot
 * @param {{ side: number, baseColor: string, tier: string, sc: number }} spec
 * @param {VoxelCtx} ctx
 */
function _populateFairyWing(pivot, spec, ctx) {
    const { side, baseColor, tier, sc } = spec;
    const { anchor, mirrorX } = _wingOrientation(side);
    const palette = {
        O: ctx.darken(baseColor, 0.14),
        W: ctx.lighten(baseColor, 0.26),
        B: baseColor,
        V: ctx.lighten(baseColor, 0.40),
        E: ctx.lighten(baseColor, 0.48),
    };

    _addShoulderBladeStrut(pivot, baseColor, side, sc, ctx);

    const wingPlane = buildPixelPlane(_FAIRY_WING_GRID, palette, {
        pixelSize: 0.08 * sc,
        thickness: 0.045 * sc,
        anchor,
        mirrorX,
        emissiveChars: 'VE',
    }, ctx);
    wingPlane.position.set(0, -0.06 * sc, -0.01 * sc);
    pivot.add(wingPlane);

    if (tier !== 'minimum') {
        const coreGem = ctx.glowBox(
            0.09 * sc,
            0.14 * sc,
            0.07 * sc,
            palette.E,
            side * 0.04 * sc,
            0.02 * sc,
            0.01 * sc,
            { emissiveIntensity: 0.85 },
        );
        pivot.add(coreGem);
    }
}

/**
 * Create symmetric left/right wing pivots, populate them, angle, and attach to `group`.
 * @param {any} group
 * @param {{ x: number, y: number, z: number, rotL: number[], rotR: number[], populate: (pivot: any, side: number) => void }} cfg
 * @param {VoxelCtx} ctx
 * @returns {{ wingL: any, wingR: any }}
 */
function _buildWingPair(group, cfg, ctx) {
    const wingL = new ctx.THREE.Group();
    wingL.position.set(-cfg.x, cfg.y, cfg.z);
    cfg.populate(wingL, -1);
    wingL.rotation.set(cfg.rotL[0], cfg.rotL[1], cfg.rotL[2]);

    const wingR = new ctx.THREE.Group();
    wingR.position.set(cfg.x, cfg.y, cfg.z);
    cfg.populate(wingR, 1);
    wingR.rotation.set(cfg.rotR[0], cfg.rotR[1], cfg.rotR[2]);

    group.add(wingL);
    group.add(wingR);
    return { wingL, wingR };
}

/**
 * Build and attach articulated voxel wings onto a character group.
 * Supports `valkyrie`, `demon`/`bat`, `fairy`/`energy`, and default `angel`/`feathered`.
 *
 * @param {any} group - Parent character `THREE.Group`.
 * @param {VoxelAcc|string} acc - Wing accessory spec.
 * @param {VoxelColors} colors - Character palette.
 * @param {'minimum'|'medium'|'high'|string} tier - LOD tier.
 * @param {VoxelCtx} ctx
 * @returns {{ wingL: any, wingR: any }|null} Pivot pair, or `null` for valkyrie head plumes.
 */
export function addVoxelWings(group, acc, colors, tier, ctx) {
    const accObj = typeof acc === 'object' && acc !== null ? acc : null;
    const baseColor = accObj?.color || colors?.accent || '#f5efe0';
    const sc = _computeWingScale(accObj, tier);
    const style = (accObj?.style || '').toLowerCase();
    const pos = accObj?.position || 'upper_back';
    const chestY = ctx.Y?.CHEST ?? 1.4;

    if (style.includes('valkyrie') || pos === 'head_top') {
        _addValkyriePlumes(group, baseColor, sc, ctx);
        return null;
    }

    if (style.includes('demon') || style.includes('bat')) {
        return _buildWingPair(group, {
            x: 0.26,
            y: chestY + 0.38, // 1.78
            z: -0.48,
            // Negative Rx pitches upper wings backward; Ry sweeps tips behind arms/torso
            rotL: [-0.06, -0.40, -0.06],
            rotR: [-0.06, 0.40, 0.06],
            populate: (pivot, side) => _populateDemonWing(pivot, { side, baseColor, tier, sc }, ctx),
        }, ctx);
    }

    if (style.includes('fairy') || style.includes('energy')) {
        return _buildWingPair(group, {
            x: 0.26,
            y: chestY + 0.36, // 1.76
            z: -0.48,
            rotL: [-0.05, -0.38, -0.04],
            rotR: [-0.05, 0.38, 0.04],
            populate: (pivot, side) => _populateFairyWing(pivot, { side, baseColor, tier, sc }, ctx),
        }, ctx);
    }

    // Default: sculpted multi-layer angel / feathered wings
    return _buildWingPair(group, {
        x: 0.26,
        y: chestY + 0.42, // 1.82
        z: -0.48,
        rotL: [-0.06, -0.40, -0.06],
        rotR: [-0.06, 0.40, 0.06],
        populate: (pivot, side) => _populateAngelWing(pivot, { side, baseColor, tier, sc }, ctx),
    }, ctx);
}
