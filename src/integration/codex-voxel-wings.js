/**
 * @module codex-voxel-wings
 * Procedural pixel-plane voxel extruder, articulated multi-style wings,
 * and handheld pixel/voxel props for the Character Codex 3D renderer.
 */

/**
 * @typedef {Object} VoxelCtx
 * @property {any} THREE
 * @property {(w: number, h: number, d: number, color: string, x: number, y: number, z: number) => any} box
 * @property {(mesh: any, rot?: number[]) => any} rotBox
 * @property {(group: any, color: string, specs: number[][]) => void} boxes
 * @property {(w: number, h: number, d: number, color: string, x: number, y: number, z: number, opts?: { emissiveIntensity?: number }) => any} glowBox
 * @property {(hex: string, amt: number) => string} lighten
 * @property {(hex: string, amt: number) => string} darken
 * @property {(a: string, b: string, t: number) => string} mixColor
 * @property {(str: string) => () => number} seededRnd
 * @property {Record<string, number>} Y
 * @property {number} [headW]
 * @property {number} [headH]
 * @property {number} [armW]
 * @property {{ headW?: number, headH?: number, armW?: number, [key: string]: any }} [bodyScale]
 */

/**
 * @typedef {Object} PixelPlaneOpts
 * @property {number} [pixelSize]
 * @property {number} [thickness]
 * @property {'center'|'left'|'right'|'bottom'} [anchor]
 * @property {boolean} [mirrorX]
 * @property {string} [emissiveChars]
 */

/**
 * @typedef {Object} VoxelAcc
 * @property {string} [type]
 * @property {string} [style]
 * @property {string} [color]
 * @property {string} [size]
 * @property {string} [position]
 */

/**
 * @typedef {Object} VoxelColors
 * @property {string} [accent]
 * @property {string} [hair]
 * @property {string} [shirt]
 */

/**
 * @typedef {Object} VoxelLimbs
 * @property {any} [armL]
 * @property {any} [armR]
 */

const _DEFAULT_PIXEL_SIZE = 0.085;
const _DEFAULT_THICKNESS = 0.08;
const _SIZE_SCALES = { small: 0.75, medium: 1.0, large: 1.25 };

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

const _SWORD_BLADE_GRID = [
    '..E..',
    '.EME.',
    '.EFE.',
    'EMFFE',
    'EMFME',
    'EMFME',
    'EMFME',
    'EMFME',
    'EMFME',
    'EMFME',
    'EMFME',
    'EMFFE',
    '.EFE.',
    '.BFB.',
];

const _DAGGER_BLADE_GRID = [
    '..E..',
    '.EME.',
    '.EFE.',
    'EMFFE',
    'EMFME',
    'EMFME',
    'EMFFE',
    '.EFE.',
    '.BFB.',
];

const _SHIELD_CREST_GRID = [
    'RRRRRRRRR',
    'RCCCCCCCR',
    'RCBBBBCCR',
    'RCBBGBBCR',
    'RCBGGGBCR',
    'RCBBGBBCR',
    '.RCBBBCR.',
    '.RCBBBCR.',
    '..RCBRC..',
    '...RRR...',
    '....R....',
];

const _AXE_HEAD_GRID = [
    '......MME.',
    '....BBMMME',
    '..DBBBBMME',
    'DDBBBBBMME',
    'DDBBFFBMME',
    'DDBBBBBMME',
    '.DDBBBBMME',
    '...BBBMMME',
    '.....MMME.',
    '.......EE.',
];

const _BATTLEAXE_HEAD_GRID = [
    '.EMM.....MME.',
    'EMMMB...BMMME',
    'EMMBBBDBBBMME',
    'EMMBBFFFBBMME',
    'EMMBBFFFBBMME',
    'EMMBBBDBBBMME',
    'EMMMB...BMMME',
    '.EMM.....MME.',
];

// ─── Pixel-plane voxel extruder ─────────────────────────────────────────────

/**
 * Resolve the horizontal center X of a merged pixel run.
 * @param {{ startCol: number, runLen: number, cols: number, anchor: string, pixelSize: number }} span
 * @returns {number}
 */
function _resolveRunCenterX(span) {
    const mid = span.startCol + span.runLen * 0.5;
    if (span.anchor === 'left') return mid * span.pixelSize;
    if (span.anchor === 'right') return (mid - span.cols) * span.pixelSize;
    return (mid - span.cols * 0.5) * span.pixelSize;
}

/**
 * Create a single merged voxel strip mesh (glow or standard toon box).
 * @param {{ w: number, h: number, d: number, color: string, x: number, y: number, emissive: boolean }} spec
 * @param {VoxelCtx} ctx
 * @returns {any}
 */
function _createPixelBox(spec, ctx) {
    if (spec.emissive && typeof ctx.glowBox === 'function') {
        return ctx.glowBox(spec.w, spec.h, spec.d, spec.color, spec.x, spec.y, 0, { emissiveIntensity: 0.8 });
    }
    return ctx.box(spec.w, spec.h, spec.d, spec.color, spec.x, spec.y, 0);
}

/**
 * Run-length merge one normalized grid row into horizontal box meshes.
 * @param {any} group
 * @param {string} rowStr
 * @param {{ y: number, cols: number, pixelSize: number, thickness: number, anchor: string, palette: Record<string, string>, emissiveChars: string }} rowState
 * @param {VoxelCtx} ctx
 */
function _appendPixelRow(group, rowStr, rowState, ctx) {
    const { y, cols, pixelSize, thickness, anchor, palette, emissiveChars } = rowState;
    let col = 0;
    while (col < cols) {
        const ch = rowStr[col];
        const color = palette?.[ch];
        if (ch === '.' || ch === ' ' || !color) {
            col += 1;
            continue;
        }
        let end = col + 1;
        while (end < cols && rowStr[end] === ch) {
            end += 1;
        }
        const runLen = end - col;
        const x = _resolveRunCenterX({ startCol: col, runLen, cols, anchor, pixelSize });
        const mesh = _createPixelBox({
            w: runLen * pixelSize,
            h: pixelSize,
            d: thickness,
            color,
            x,
            y,
            emissive: emissiveChars.includes(ch),
        }, ctx);
        group.add(mesh);
        col = end;
    }
}

/**
 * Extrude an ASCII pixel-art grid into a low-mesh-count `THREE.Group`.
 * Horizontally merges contiguous identical characters per row into single boxes.
 *
 * @param {string[]} grid - Rows top-to-bottom; `.` and space are transparent.
 * @param {Record<string, string>} palette - Map from character to CSS/hex color.
 * @param {PixelPlaneOpts|null|undefined} opts
 * @param {VoxelCtx} ctx
 * @returns {any} THREE.Group containing the extruded voxel strips.
 */
export function buildPixelPlane(grid, palette, opts, ctx) {
    const group = new ctx.THREE.Group();
    if (!Array.isArray(grid) || grid.length === 0) return group;

    const cfg = opts || {};
    const pixelSize = cfg.pixelSize ?? _DEFAULT_PIXEL_SIZE;
    const thickness = cfg.thickness ?? _DEFAULT_THICKNESS;
    const anchor = cfg.anchor ?? 'center';
    const mirrorX = Boolean(cfg.mirrorX);
    const emissiveChars = typeof cfg.emissiveChars === 'string' ? cfg.emissiveChars : '';

    let cols = 0;
    for (const row of grid) {
        if (typeof row === 'string' && row.length > cols) cols = row.length;
    }
    if (cols === 0) return group;

    const rows = grid.length;
    for (let r = 0; r < rows; r += 1) {
        const raw = typeof grid[r] === 'string' ? grid[r] : '';
        const padded = raw.padEnd(cols, '.');
        const rowStr = mirrorX ? padded.split('').reverse().join('') : padded;
        const y = anchor === 'bottom'
            ? (rows - 0.5 - r) * pixelSize
            : (rows * 0.5 - 0.5 - r) * pixelSize;

        _appendPixelRow(group, rowStr, {
            y,
            cols,
            pixelSize,
            thickness,
            anchor,
            palette: palette || {},
            emissiveChars,
        }, ctx);
    }

    return group;
}

// ─── Wing builders ──────────────────────────────────────────────────────────

/**
 * Compute accessory scale with tier caps.
 * @param {VoxelAcc|null} accObj
 * @param {string} tier
 * @returns {number}
 */
function _computeWingScale(accObj, tier) {
    const raw = _SIZE_SCALES[accObj?.size ?? 'medium'] ?? 1.0;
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

    const grid = isDagger ? _DAGGER_BLADE_GRID : _SWORD_BLADE_GRID;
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
    const shieldPlane = buildPixelPlane(_SHIELD_CREST_GRID, {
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
    const grid = isDouble ? _BATTLEAXE_HEAD_GRID : _AXE_HEAD_GRID;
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
    const sc = _SIZE_SCALES[accObj?.size ?? 'medium'] ?? 1.0;
    const armW = ctx.armW ?? ctx.bodyScale?.armW ?? 0.5;

    const target = _resolvePropTarget(limbs, type, pos);
    if (!target) return null;

    const prop = _createPropByType(type, color, target.side, { sc, armW }, ctx);
    if (!prop) return null;
    target.arm.add(prop);
    return prop;
}
