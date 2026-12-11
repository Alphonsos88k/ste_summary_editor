/**
 * @module codex-voxel-outfits
 * Procedural 3D outfit shells, belt buckles, footwear, character poses,
 * emissive accents, and diorama base-plate backdrops for the Character Codex
 * voxel renderer.
 */

// ─── Type definitions for JSDoc / tsc --noEmit ────────────────────────────

/**
 * @typedef {Object} BodyScale
 * @property {number} bx
 * @property {number} bz
 * @property {number} [shoulderScale]
 * @property {number} [armW]
 * @property {number} [legW]
 * @property {number} [bellyDepth]
 * @property {number} [waistScale]
 * @property {number} [headW]
 * @property {number} [headH]
 * @property {boolean} [hasShell]
 */

/**
 * @typedef {Object} NormalizedScale
 * @property {number} bx
 * @property {number} bz
 * @property {number} shoulderScale
 * @property {number} armW
 * @property {number} legW
 * @property {number} bellyDepth
 * @property {number} waistScale
 * @property {number} headW
 * @property {number} headH
 * @property {boolean} hasShell
 */

/**
 * @typedef {Object} VoxelCtx
 * @property {any} THREE
 * @property {(w: number, h: number, d: number, color: string, x: number, y: number, z: number) => any} box
 * @property {(mesh: any, rot?: number[]) => any} rotBox
 * @property {(group: any, color: string, specs: Array<any[]>) => void} boxes
 * @property {(w: number, h: number, d: number, color: string, x: number, y: number, z: number, opts?: Record<string, any>) => any} glowBox
 * @property {(hex: string, amt: number) => string} lighten
 * @property {(hex: string, amt: number) => string} darken
 * @property {(a: string, b: string, t: number) => string} mixColor
 * @property {(str: string) => () => number} seededRnd
 * @property {() => any} [toonGradient]
 * @property {Record<string, number>} [Y]
 */

/**
 * @typedef {Object} CharacterLimbs
 * @property {any} [armL]
 * @property {any} [armR]
 * @property {any} [legL]
 * @property {any} [legR]
 * @property {any} [wingL]
 * @property {any} [wingR]
 * @property {any} [headGroup]
 */

/**
 * @typedef {Object} AnimatedMeshRef
 * @property {any} mesh
 * @property {number} baseY
 * @property {number} phase
 */

/**
 * @typedef {Object} StageRefs
 * @property {any} [gridHelper]
 * @property {AnimatedMeshRef[]} [animatedMeshes]
 * @property {boolean} [hasGroundPlate]
 */

// ─── Shared constants ─────────────────────────────────────────────────────

const _DEFAULT_Y = {
    HEAD: 2.65,
    HAIR: 3.17,
    CHEST: 1.4,
    HIP: 0.2,
    SHOE: -0.46,
    COLLAR: 2.05,
    CUFF: 0.8,
};

const _SKY_ONLY = new Set(['clouds', 'sky', 'void', 'dark', 'abyss', 'shadow']);

const _AUTUMN_PALETTE = ['#c83c18', '#e07020', '#e8a020'];

const _GROUND_THEMES = [
    { rx: /castle|dungeon|stone|ruin/, top: '#64605c', rim: '#3d3937', accent: '#7c7872' },
    { rx: /autumn|fall/, top: '#7a5c32', rim: '#4c341a', accent: '#a85a24' },
    { rx: /forest|field|meadow|outdoor|plain/, top: '#527c38', rim: '#3c5228', accent: '#689448' },
    { rx: /lake|ocean|sea|river|beach|water/, top: '#b8a868', rim: '#7e6e42', accent: '#cbb876' },
    { rx: /cave/, top: '#3a383c', rim: '#242228', accent: '#4c4a50' },
    { rx: /city|urban|downtown|street|neon|night/, top: '#343844', rim: '#20222a', accent: '#4d5262' },
    { rx: /fire|lava|volcano|hell|inferno/, top: '#3e2624', rim: '#241212', accent: '#d84a18' },
    { rx: /ice|snow|frozen|tundra|arctic/, top: '#b8d4e4', rim: '#688aa4', accent: '#dceef8' },
    { rx: /magic|arcane|myst/, top: '#3e2e5c', rim: '#24183c', accent: '#9854e8' },
    { rx: /gold|throne|palace|royal/, top: '#7a6228', rim: '#4c3a14', accent: '#d8b040' },
];

// ─── Belt & 3D buckle ─────────────────────────────────────────────────────

/**
 * Normalize optional extended build fields so every shell helper sees consistent defaults.
 * @param {BodyScale|null|undefined} bodyScale
 * @returns {NormalizedScale}
 */
function _normalizeScale(bodyScale) {
    return {
        bx: bodyScale?.bx ?? 1,
        bz: bodyScale?.bz ?? 0.62,
        shoulderScale: bodyScale?.shoulderScale ?? 1,
        armW: bodyScale?.armW ?? 0.5,
        legW: bodyScale?.legW ?? 0.44,
        bellyDepth: bodyScale?.bellyDepth ?? 0,
        waistScale: bodyScale?.waistScale ?? 1,
        headW: bodyScale?.headW ?? 1,
        headH: bodyScale?.headH ?? 1,
        hasShell: Boolean(bodyScale?.hasShell),
    };
}

/**
 * Return the normalized accessory type string in lowercase.
 * @param {unknown} acc
 * @returns {string}
 */
function _accTypeLower(acc) {
    if (typeof acc === 'string') return acc.toLowerCase();
    if (typeof acc === 'object' && acc !== null && 'type' in acc) {
        return String(/** @type {{ type?: unknown }} */ (acc).type ?? '').toLowerCase();
    }
    return '';
}

/**
 * Return true when a character spec includes an active belt accessory.
 * @param {Record<string, any>|null|undefined} spec
 * @returns {boolean}
 */
function _hasBeltAccessory(spec) {
    if (spec?.hasBelt) return true;
    const accs = Array.isArray(spec?.accessories) ? spec.accessories : [];
    return accs.some(a => _accTypeLower(a) === 'belt');
}

/**
 * Resolve the active belt strap color from accessories or fallback to footwear leather.
 * @param {Record<string, any>|null|undefined} spec
 * @returns {string}
 */
function _resolveBeltColor(spec) {
    const accs = Array.isArray(spec?.accessories) ? spec.accessories : [];
    const beltAcc = accs.find(a => _accTypeLower(a) === 'belt');
    if (typeof beltAcc === 'object' && beltAcc !== null && beltAcc.color) {
        return beltAcc.color;
    }
    return spec?.colors?.shoes || '#4a2a10';
}

/**
 * Attach a front-left diagonal hip pouch directly onto the waist belt.
 * @param {any} group
 * @param {string} beltColor
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addBeltHipPouch(group, beltColor, scale, ctx) {
    if (group.userData?._hasBeltPouch) return;
    if (!group.userData) group.userData = {};
    group.userData._hasBeltPouch = true;

    const { bx, bz, shoulderScale, armW, bellyDepth, waistScale, hasShell } = scale;
    const waistBx = bx * waistScale;
    const bellyFrontZ = bz * 0.5 + bellyDepth;
    const beltW = Math.max(waistBx, bx) + 0.08;
    const beltFrontZ = bellyFrontZ + (hasShell ? 0.08 : 0.055);
    const handW = armW * 0.92;
    const armX = (bx * shoulderScale) * 0.5 + armW * 0.5 + 0.02;
    const maxSafeX = Math.max(0.22, armX - handW * 0.5 - 0.08);
    const pouchX = -Math.min(beltW * 0.36, maxSafeX, Math.max(0.24, waistBx * 0.42));
    const pouchZ = beltFrontZ + 0.04;
    const pouchCol = ctx.darken(beltColor || '#4a2a10', 0.05);

    const pouch = new ctx.THREE.Group();
    pouch.position.set(pouchX, 0.8, pouchZ);
    pouch.rotation.set(0, -0.22, 0);
    pouch.add(ctx.box(0.17, 0.19, 0.11, pouchCol, 0, 0, 0));
    pouch.add(ctx.box(0.185, 0.07, 0.125, ctx.lighten(pouchCol, 0.1), 0, 0.075, 0.004));
    pouch.add(ctx.box(0.05, 0.05, 0.03, '#d8b040', 0, 0.035, 0.062));
    group.add(pouch);
}

/**
 * Pick a high-contrast metallic buckle color for the given belt color.
 * @param {string} beltColor
 * @param {VoxelCtx} ctx
 * @returns {string}
 */
function _pickBuckleColor(beltColor, ctx) {
    const col = new ctx.THREE.Color(beltColor);
    const maxCh = Math.max(col.r, col.g, col.b);
    const minCh = Math.min(col.r, col.g, col.b);
    const luma = 0.299 * col.r + 0.587 * col.g + 0.114 * col.b;
    if (maxCh - minCh < 0.08 && luma > 0.35) {
        return ctx.lighten(beltColor, 0.35);
    }
    return '#d8b040';
}

/**
 * Add a waist belt strictly outside the torso (and belly) with a 3D framed
 * front buckle, recessed inner block, and optional belt-mounted hip pouch.
 * @param {any} group
 * @param {string} color
 * @param {BodyScale} bodyScale
 * @param {VoxelCtx} ctx
 * @param {{ withPouch?: boolean }} [opts]
 */
export function addBeltWithBuckle(group, color, bodyScale, ctx, opts = {}) {
    const scale = _normalizeScale(bodyScale);
    const { bx, bz, bellyDepth, waistScale, hasShell } = scale;
    const bellyFrontZ = bz * 0.5 + bellyDepth;
    const beltW = Math.max(bx * waistScale, bx) + 0.08;
    const beltPad = hasShell ? 0.16 : 0.11;
    const beltD = bz + bellyDepth * 2 + beltPad;
    const beltCol = color || '#4a2a10';
    const buckleCol = _pickBuckleColor(beltCol, ctx);
    const recessCol = ctx.darken(beltCol, 0.22);
    const bzFront = bellyFrontZ + (hasShell ? 0.11 : 0.065);
    const recessZ = bzFront - 0.008;
    const prongZ = bzFront + 0.025;

    // Waist band centered at z = 0 hugging hips & belly without shelf overhang
    group.add(ctx.box(beltW, 0.22, beltD, beltCol, 0, 0.88, 0));

    // 4-bar 3D front buckle frame (staggered depth on side bars to avoid coplanar planes)
    ctx.boxes(group, buckleCol, [
        [0.3, 0.055, 0.07, 0, 0.9775, bzFront],
        [0.3, 0.055, 0.07, 0, 0.7825, bzFront],
        [0.054, 0.142, 0.066, -0.1225, 0.88, bzFront],
        [0.054, 0.142, 0.066, 0.1225, 0.88, bzFront],
    ]);

    // Recessed inner leather block + metallic prong stud
    group.add(ctx.box(0.188, 0.138, 0.05, recessCol, 0, 0.88, recessZ));
    group.add(ctx.box(0.06, 0.04, 0.03, buckleCol, -0.04, 0.88, prongZ));

    if (opts?.withPouch) {
        _addBeltHipPouch(group, beltCol, scale, ctx);
    }
}

// ─── Layered 3D outfit shells ─────────────────────────────────────────────

/**
 * Choose a distinct coat color so open coat panels contrast with inner shirt/belly.
 * @param {Record<string, any>} colors
 * @param {VoxelCtx} ctx
 * @returns {string}
 */
function _coatColor(colors, ctx) {
    const explicit = colors.jacket || colors.coat || colors.outfit_color;
    if (explicit) return explicit;
    const base = colors.shirt || '#4a5a7a';
    const col = new ctx.THREE.Color(base);
    const luma = 0.299 * col.r + 0.587 * col.g + 0.114 * col.b;
    return luma < 0.18 ? ctx.lighten(base, 0.1) : ctx.darken(base, 0.1);
}

/**
 * Add sized arm sleeves (`armW + 0.045`) and cuffs (`armW + 0.075`) to both arms.
 * @param {CharacterLimbs} limbs
 * @param {string} sleeveCol
 * @param {string} cuffCol
 * @param {number} sleeveH
 * @param {number} armW
 * @param {VoxelCtx} ctx
 */
function _addArmSleevesAndCuffs(limbs, sleeveCol, cuffCol, sleeveH, armW, ctx) {
    const sleeveW = armW + 0.045;
    const cuffW = armW + 0.075;
    for (const arm of [limbs?.armL, limbs?.armR]) {
        if (!arm) continue;
        arm.add(ctx.box(sleeveW, sleeveH, sleeveW, sleeveCol, 0, -0.3, 0));
        arm.add(ctx.box(cuffW, 0.09, cuffW, cuffCol, 0, -0.66, 0));
    }
}

/**
 * Check whether spec explicitly requests a shoulder_pad accessory.
 * @param {Record<string, any>|null|undefined} spec
 * @returns {boolean}
 */
function _hasShoulderPadAccessory(spec) {
    const accs = Array.isArray(spec?.accessories) ? spec.accessories : [];
    return accs.some(a => _accTypeLower(a) === 'shoulder_pad');
}

/**
 * Add open jacket / coat shells, sleeves, hem flaps, and lapels/shearling trim.
 * Upper-chest pieces anchor to `chestFrontZ = bz * 0.5`; waist/hem pieces anchor
 * to `bellyFrontZ = bz * 0.5 + bellyDepth`.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addOpenJacket(group, limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const { bx, bz, shoulderScale, armW, bellyDepth, waistScale } = scale;
    const shoulderBx = bx * shoulderScale;
    const waistBx = bx * waistScale;
    const chestFrontZ = bz * 0.5;
    const bellyFrontZ = bz * 0.5 + bellyDepth;
    const coatCol = _coatColor(c, ctx);
    const coatDark = ctx.darken(coatCol, 0.08);
    const coatLight = ctx.lighten(coatCol, 0.08);
    const hasBelly = Boolean(spec?.zones?.belly || c.zones?.belly);
    const shearling = '#f4ede0';
    const upperSideX = shoulderBx * 0.5 + 0.005;
    const lowerSideX = Math.max(shoulderBx, waistBx) * 0.5 + 0.005;
    const lowerTilt = bellyDepth > 0 ? -Math.min(0.16, bellyDepth * 0.65) : 0;

    for (const side of [-1, 1]) {
        // Upper chest front panels + lapels snug against chestFrontZ (y >= 1.54)
        group.add(ctx.box(shoulderBx * 0.36, 0.56, 0.07, coatCol, side * shoulderBx * 0.29, 1.72, chestFrontZ + 0.042));
        const lapel = ctx.box(Math.min(0.18, shoulderBx * 0.2), 0.38, 0.06, coatLight, side * shoulderBx * 0.18, 1.84, chestFrontZ + 0.078);
        group.add(ctx.rotBox(lapel, [0.06, -side * 0.12, -side * 0.24]));

        // Lower belly/waist front panels + angled hem flaps clearing bellyFrontZ (y <= 1.50)
        const lowerPanel = ctx.box(waistBx * 0.36, 0.62, 0.066, coatCol, side * waistBx * 0.29, 1.13, bellyFrontZ + 0.045);
        group.add(ctx.rotBox(lowerPanel, [lowerTilt, 0, 0]));
        const flap = ctx.box(waistBx * 0.38, 0.34, 0.07, coatDark, side * waistBx * 0.3, 0.68, bellyFrontZ + 0.055);
        group.add(ctx.rotBox(flap, [-0.07, 0, side * 0.06]));

        // Upper & lower side wrap panels + lower side flap (staggered Y heights avoid coplanar corners)
        group.add(ctx.box(0.1, 0.54, bz + 0.048, coatCol, side * upperSideX, 1.722, 0));
        group.add(ctx.box(0.096, 0.6, bz + bellyDepth + 0.05, coatCol, side * lowerSideX, 1.13, bellyDepth * 0.5));
        const sideFlap = ctx.box(0.1, 0.32, bz + bellyDepth + 0.04, coatDark, side * (waistBx * 0.5 + 0.005), 0.67, bellyDepth * 0.5);
        group.add(ctx.rotBox(sideFlap, [0, 0, side * 0.06]));
    }

    // Back coat panels + rear tail flap + rear collar (widths stay strictly inside beltW and distinct)
    group.add(ctx.box(shoulderBx + 0.068, 0.57, 0.07, coatDark, 0, 1.716, -(bz * 0.5 + 0.04)));
    group.add(ctx.box(waistBx + 0.062, 0.62, 0.068, coatDark, 0, 1.13, -(bz * 0.5 + 0.042)));
    group.add(ctx.rotBox(ctx.box(waistBx + 0.12, 0.38, 0.07, coatDark, 0, 0.66, -(bz * 0.5 + 0.062)), [0.08, 0, 0]));
    group.add(ctx.box(shoulderBx * 0.72, 0.16, 0.08, coatLight, 0, 2.04, -(bz * 0.5 + 0.02)));

    // Jacket sleeves on armL / armR scaled to armW
    const cuffCol = hasBelly ? shearling : coatDark;
    _addArmSleevesAndCuffs(limbs, coatCol, cuffCol, 0.76, armW, ctx);

    if (hasBelly) {
        _addShearlingCollar(group, scale, shearling, ctx);
    }
    if (!_hasBeltAccessory(spec)) {
        const hemTrimCol = ctx.lighten(c.shirt || '#35b3cc', 0.1);
        group.add(ctx.box(waistBx * 0.56, 0.065, 0.045, hemTrimCol, 0, 0.79, bellyFrontZ + 0.028));
    }
}

/**
 * Add fluffy cream/ivory shearling collar trim anchored to chestFrontZ.
 * @param {any} group
 * @param {NormalizedScale} scale
 * @param {string} shearling
 * @param {VoxelCtx} ctx
 */
function _addShearlingCollar(group, scale, shearling, ctx) {
    const { bx, bz, shoulderScale } = scale;
    const shoulderBx = bx * shoulderScale;
    const chestFrontZ = bz * 0.5;
    const shade = ctx.darken(shearling, 0.05);
    for (const side of [-1, 1]) {
        const frontTrim = ctx.box(0.2, 0.32, 0.08, shearling, side * shoulderBx * 0.17, 1.9, chestFrontZ + 0.085);
        group.add(ctx.rotBox(frontTrim, [0.05, -side * 0.1, -side * 0.24]));
        group.add(ctx.box(0.22, 0.18, bz * 0.65, shearling, side * shoulderBx * 0.36, 2.07, 0.02));
    }
    group.add(ctx.box(shoulderBx * 0.78, 0.18, 0.16, shade, 0, 2.09, -(bz * 0.5 - 0.01)));
}

/**
 * Add twin front & back suspender straps with metallic clips above the belt.
 * @param {any} group
 * @param {Record<string, any>} colors
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addSuspenders(group, colors, scale, ctx) {
    const { bx, bz, shoulderScale, bellyDepth, waistScale } = scale;
    const shoulderBx = bx * shoulderScale;
    const waistBx = bx * waistScale;
    const chestFrontZ = bz * 0.5;
    const bellyFrontZ = bz * 0.5 + bellyDepth;
    const rawStrap = colors.suspenders || colors.accent || '#6a4020';
    const strapCol = rawStrap === colors.shirt ? ctx.darken(rawStrap, 0.18) : rawStrap;
    const clipCol = '#c8ced8';
    const backStrapZ = -(bz * 0.5 + 0.045);
    const backClipZ = -(bz * 0.5 + 0.05);

    for (const side of [-1, 1]) {
        const sxTop = side * shoulderBx * 0.22;
        const sxBot = side * waistBx * 0.22;
        const sxMid = (sxTop + sxBot) * 0.5;
        group.add(ctx.box(0.112, 0.54, 0.05, strapCol, sxTop, 1.76, chestFrontZ + 0.052));
        group.add(ctx.box(0.106, 0.52, 0.046, strapCol, sxBot, 1.25, bellyFrontZ + 0.055));
        group.add(ctx.box(0.11, 1.0, 0.05, strapCol, sxMid, 1.5, backStrapZ));
        group.add(ctx.box(0.09, 0.16, bz + 0.11, strapCol, sxTop, 2.04, 0));
        // Metallic clip blocks just above belt (y = 1.01)
        group.add(ctx.box(0.13, 0.11, 0.07, clipCol, sxBot, 1.01, bellyFrontZ + 0.058));
        group.add(ctx.box(0.13, 0.11, 0.07, clipCol, sxBot, 1.01, backClipZ));
    }
    group.add(ctx.box(0.26, 0.16, 0.04, ctx.darken(strapCol, 0.1), 0, 1.54, -(bz * 0.5 + 0.047)));
}

/**
 * Add heavy tiered knight shoulder pauldrons onto arms when no shoulder_pad accessory overrides them.
 * @param {CharacterLimbs} limbs
 * @param {string} plateCol
 * @param {string} plateDark
 * @param {string} trimCol
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addArmorPauldrons(limbs, plateCol, plateDark, trimCol, scale, ctx) {
    const { armW, shoulderScale } = scale;
    const pScale = Math.max(0.85, shoulderScale);
    const pauldronW = armW + 0.13 * pScale;
    const pauldronD = armW + 0.14;
    for (const [arm, side] of [[limbs?.armL, -1], [limbs?.armR, 1]]) {
        if (!arm) continue;
        arm.add(ctx.box(pauldronW, 0.2, pauldronD, plateCol, side * 0.04, 0.03, 0));
        arm.add(ctx.box(pauldronW * 0.76, 0.07, pauldronD * 0.84, trimCol, side * 0.04, 0.145, 0));
        arm.add(ctx.box(armW + 0.085, 0.1, armW + 0.1, plateDark, side * 0.04, -0.1, 0));
    }
}

/**
 * Add beveled breastplate, emblem core, pauldrons, waist tasset plates, and gauntlet bracers.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addArmorOutfit(group, limbs, spec, scale, ctx) {
    const colors = spec?.colors ?? {};
    const species = String(spec?.species ?? colors?.species ?? '').toLowerCase();
    const { bx, bz, shoulderScale, armW, bellyDepth, waistScale } = scale;
    const shoulderBx = bx * shoulderScale;
    const waistBx = bx * waistScale;
    const chestFrontZ = bz * 0.5;
    const bellyFrontZ = bz * 0.5 + bellyDepth;
    const plateCol = colors.armor || colors.accent || '#8c96a4';
    const plateDark = ctx.darken(plateCol, 0.12);
    const plateLight = ctx.lighten(plateCol, 0.1);
    const emblemCol = colors.accent && colors.accent !== plateCol ? colors.accent : '#d8b040';

    // Breastplate + beveled upper step + backplate + gorget anchored to chestFrontZ
    group.add(ctx.box(shoulderBx + 0.08, 0.84, 0.08, plateCol, 0, 1.54, chestFrontZ + 0.04));
    group.add(ctx.box(shoulderBx * 0.78, 0.44, 0.06, plateLight, 0, 1.66, chestFrontZ + 0.07));
    group.add(ctx.box(shoulderBx + 0.08, 0.84, 0.07, plateDark, 0, 1.54, -(bz * 0.5 + 0.035)));
    group.add(ctx.box(shoulderBx * 0.76, 0.13, bz + 0.1, plateLight, 0, 2.02, 0));

    // Diamond emblem frame + core
    const diamond = ctx.box(0.25, 0.25, 0.04, ctx.darken(emblemCol, 0.15), 0, 1.66, chestFrontZ + 0.105);
    group.add(ctx.rotBox(diamond, [0, 0, Math.PI / 4]));
    group.add(ctx.box(0.14, 0.14, 0.04, emblemCol, 0, 1.66, chestFrontZ + 0.12));

    // Front, side, and rear waist tasset plates
    for (const side of [-1, 1]) {
        const frontTasset = ctx.box(waistBx * 0.38, 0.34, 0.06, plateDark, side * waistBx * 0.27, 0.72, bellyFrontZ + 0.055);
        group.add(ctx.rotBox(frontTasset, [-0.12, 0, side * 0.06]));
        const trimTasset = ctx.box(waistBx * 0.34, 0.1, 0.05, plateCol, side * waistBx * 0.28, 0.58, bellyFrontZ + 0.085);
        group.add(ctx.rotBox(trimTasset, [-0.12, 0, side * 0.06]));
        const sideTasset = ctx.box(0.06, 0.36, (bz + bellyDepth) * 0.76, plateDark, side * (waistBx * 0.5 + 0.05), 0.72, bellyDepth * 0.5);
        group.add(ctx.rotBox(sideTasset, [0, 0, side * 0.1]));
    }
    group.add(ctx.rotBox(ctx.box(waistBx * 0.88, 0.34, 0.06, plateDark, 0, 0.72, -(bz * 0.5 + 0.055)), [0.12, 0, 0]));

    if (!_hasShoulderPadAccessory(spec)) {
        const pauldronTrim = species === 'lion' ? emblemCol : plateLight;
        _addArmorPauldrons(limbs, plateCol, plateDark, pauldronTrim, scale, ctx);
    }

    // Upper arm guards + forearm gauntlet bracers scaled to armW
    const sleeveW = armW + 0.045;
    const cuffW = armW + 0.075;
    for (const arm of [limbs?.armL, limbs?.armR]) {
        if (!arm) continue;
        arm.add(ctx.box(sleeveW, 0.34, sleeveW, plateCol, 0, -0.28, 0));
        arm.add(ctx.box(cuffW, 0.3, cuffW, plateDark, 0, -0.64, 0));
        arm.add(ctx.box(armW + 0.092, 0.06, armW + 0.092, plateLight, 0, -0.75, 0));
    }
}

/**
 * Add lower tunic skirt/hem band, sleeves, kangaroo pocket, and rolled neck cowl.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {boolean} isHoodie
 * @param {VoxelCtx} ctx
 */
function _addHoodieOrTunic(group, limbs, spec, scale, isHoodie, ctx) {
    const colors = spec?.colors ?? {};
    const { bx, bz, shoulderScale, armW, bellyDepth, waistScale } = scale;
    const shoulderBx = bx * shoulderScale;
    const waistBx = bx * waistScale;
    const chestFrontZ = bz * 0.5;
    const bellyFrontZ = bz * 0.5 + bellyDepth;
    const baseCol = colors.shirt || '#35b3cc';
    const shadeDark = ctx.darken(baseCol, 0.1);
    const shadeLight = ctx.lighten(baseCol, 0.1);
    const trimCol = isHoodie ? shadeLight : colors.accent || shadeLight;

    // Lower tunic skirt / hem band + contrasting bottom trim
    group.add(ctx.box(waistBx + 0.1, 0.36, bz + bellyDepth + 0.1, shadeDark, 0, 0.72, bellyDepth * 0.5));
    group.add(ctx.box(waistBx + 0.12, 0.08, bz + bellyDepth + 0.12, trimCol, 0, 0.55, bellyDepth * 0.5));
    if (!_hasBeltAccessory(spec)) {
        group.add(ctx.box(waistBx + 0.11, 0.042, bz + bellyDepth + 0.11, trimCol, 0, 0.905, bellyDepth * 0.5));
    }

    // Long sleeves + ribbed cuffs on armL / armR scaled to armW
    _addArmSleevesAndCuffs(limbs, baseCol, shadeDark, 0.72, armW, ctx);

    // Front kangaroo pocket + angled pocket welts at bellyFrontZ
    group.add(ctx.box(waistBx * 0.58, 0.3, 0.07, shadeLight, 0, 1.04, bellyFrontZ + 0.04));
    for (const side of [-1, 1]) {
        const welt = ctx.box(0.06, 0.24, 0.06, shadeDark, side * waistBx * 0.3, 1.03, bellyFrontZ + 0.052);
        group.add(ctx.rotBox(welt, [0, 0, side * 0.22]));
        group.add(ctx.box(0.18, 0.18, bz * 0.72, baseCol, side * shoulderBx * 0.38, 2.05, 0));
    }

    // Rolled neck cowl + back hood fold anchored to chestFrontZ
    const cowlY = ctx.Y?.COLLAR ?? _DEFAULT_Y.COLLAR;
    group.add(ctx.rotBox(ctx.box(shoulderBx * 0.78, 0.18, 0.16, shadeLight, 0, cowlY, chestFrontZ - 0.02), [0.12, 0, 0]));
    group.add(ctx.rotBox(ctx.box(shoulderBx * 0.84, 0.24, 0.24, shadeDark, 0, cowlY - 0.02, -(bz * 0.5 + 0.06)), [-0.18, 0, 0]));

    if (isHoodie) {
        const cordCol = colors.accent || '#ece8de';
        const cordX = Math.max(0.11, shoulderBx * 0.14);
        for (const side of [-1, 1]) {
            group.add(ctx.box(0.04, 0.24, 0.03, cordCol, side * cordX, 1.84, chestFrontZ + 0.045));
            group.add(ctx.box(0.048, 0.05, 0.038, shadeDark, side * cordX, 1.71, chestFrontZ + 0.046));
        }
    } else {
        group.add(ctx.box(0.14, 0.22, 0.04, trimCol, 0, 1.9, chestFrontZ + 0.032));
    }
}

/**
 * Add stylized 3D tunic layering when outfit_style is empty on medium/high tiers:
 * layered waist shirt fold + hem lip, V-collar placket, rolled sleeve cuffs, and trouser cuffs.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addStylizedTunicDetails(group, limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const { bx, bz, shoulderScale, armW, legW, bellyDepth, waistScale } = scale;
    const shoulderBx = bx * shoulderScale;
    const waistBx = bx * waistScale;
    const chestFrontZ = bz * 0.5;
    const shirtCol = c.shirt || '#35b3cc';
    const pantsCol = c.pants || '#6a4a9a';
    const shirtDark = ctx.darken(shirtCol, 0.1);
    const shirtLight = ctx.lighten(shirtCol, 0.14);

    // Layered waist shirt fold + subtle under-hem lip tapering under belly
    const foldD = bz + bellyDepth * 0.65 + 0.09;
    const foldZ = bellyDepth * 0.25;
    group.add(ctx.box(waistBx + 0.09, 0.15, foldD, shirtDark, 0, 0.77, foldZ));
    group.add(ctx.box(waistBx + 0.05, 0.07, bz + bellyDepth * 0.65 + 0.05, shirtLight, 0, 0.68, foldZ));

    // Tailored collar ring + front V-collar placket + angled collar fold tabs on chestFrontZ
    group.add(ctx.box(shoulderBx * 0.62, 0.07, bz + 0.045, shirtLight, 0, 2.03, 0));
    group.add(ctx.box(0.12, 0.24, 0.04, shirtLight, 0, 1.88, chestFrontZ + 0.038));
    for (const side of [-1, 1]) {
        const tab = ctx.box(0.16, 0.11, 0.045, shirtLight, side * shoulderBx * 0.16, 1.96, chestFrontZ + 0.032);
        group.add(ctx.rotBox(tab, [0.06, 0, -side * 0.22]));
    }
    if (!_hasBeltAccessory(spec) && waistScale >= 0.9) {
        group.add(ctx.box(0.15, 0.17, 0.035, shirtDark, shoulderBx * 0.25, 1.66, chestFrontZ + 0.024));
    }

    // Rolled sleeve cuffs + sized sleeve shells on armL / armR
    const sleeveW = armW + 0.045;
    const cuffW = armW + 0.075;
    const sleeveCol = ctx.lighten(shirtCol, 0.04);
    for (const arm of [limbs?.armL, limbs?.armR]) {
        if (!arm) continue;
        arm.add(ctx.box(sleeveW, 0.56, sleeveW, sleeveCol, 0, -0.26, 0));
        arm.add(ctx.box(cuffW, 0.1, cuffW, shirtLight, 0, -0.56, 0));
    }

    // Folded trouser cuffs on legL / legR (stagger above ankle when footwear adds its own cuff)
    const shoesStyle = (c.shoes_style ?? spec?.shoes_style ?? '').toLowerCase();
    const hasFootwearCuff = /sneaker|boot|hoof|hooves|paw/.test(shoesStyle);
    const legCuffW = legW * 1.08;
    const legCuffD = Math.max(0.8 * bz, legW) + 0.07;
    const legCuffY = hasFootwearCuff ? -0.88 : -1.06;
    const pantCuffCol = ctx.darken(pantsCol, 0.12);
    for (const leg of [limbs?.legL, limbs?.legR]) {
        if (leg) leg.add(ctx.box(legCuffW, 0.11, legCuffD, pantCuffCol, 0, legCuffY, 0));
    }
}

/**
 * Add sneaker soles, tongue/lace strips, and trouser cuff rings to legs.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} colors
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addSneakers(limbs, colors, scale, ctx) {
    const { bz, legW } = scale;
    const soleW = legW * 1.15;
    const cuffW = legW * 1.08;
    const cuffD = Math.max(0.8 * bz, legW) + 0.07;
    const legRatio = legW / 0.44;
    const soleCol = '#f2f0ea';
    const tongueCol = ctx.lighten(colors.shoes || '#333333', 0.14);
    const cuffCol = ctx.darken(colors.pants || '#2a2a4a', 0.1);

    for (const leg of [limbs?.legL, limbs?.legR]) {
        if (!leg) continue;
        leg.add(ctx.box(soleW, 0.088, 0.76, soleCol, 0, -1.354, 0.05));
        leg.add(ctx.box(legW * 1.08, 0.11, 0.13, soleCol, 0, -1.318, 0.36));
        leg.add(ctx.rotBox(ctx.box(0.24 * legRatio, 0.16, 0.08, tongueCol, 0, -1.14, 0.24), [-0.25, 0, 0]));
        leg.add(ctx.box(0.26 * legRatio, 0.04, 0.06, soleCol, 0, -1.17, 0.278));
        leg.add(ctx.box(0.26 * legRatio, 0.04, 0.06, soleCol, 0, -1.23, 0.326));
        leg.add(ctx.box(cuffW, 0.12, cuffD, cuffCol, 0, -1.06, 0));
    }
}

/**
 * Add cloven hoof toe/notch geometry and furry fetlock cuffs to legs.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addHooves(limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const { bz, legW } = scale;
    const cuffW = legW * 1.08;
    const cuffD = Math.max(0.8 * bz, legW) + 0.1;
    const hoofCol = c.shoes || '#1a0a04';
    const toeCol = ctx.darken(hoofCol, 0.05);
    const fetlockCol = spec?.zones?.belly || ctx.lighten(c.skin || c.hair || '#8a5a2a', 0.08);

    for (const leg of [limbs?.legL, limbs?.legR]) {
        if (!leg) continue;
        leg.add(ctx.box(legW * 0.44, 0.22, 0.12, toeCol, -legW * 0.3, -1.285, 0.37));
        leg.add(ctx.box(legW * 0.44, 0.22, 0.12, toeCol, legW * 0.3, -1.285, 0.37));
        leg.add(ctx.box(legW * 0.17, 0.23, 0.06, '#090503', 0, -1.278, 0.39));
        leg.add(ctx.box(legW * 0.48, 0.12, 0.08, hoofCol, 0, -1.2, -0.31));
        leg.add(ctx.box(cuffW, 0.18, cuffD, fetlockCol, 0, -1.08, 0.01));
    }
}

/**
 * Add tiered animal toe pads, claws, and padded paw cuffs to legs.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addPaws(limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const species = String(spec?.species ?? c.species ?? '').toLowerCase();
    const { bz, legW } = scale;
    const cuffW = legW * 1.08;
    const cuffD = Math.max(0.8 * bz, legW) + 0.1;
    const legRatio = legW / 0.44;
    const pawCol = c.shoes || c.skin || '#8a5a2a';
    const outerCol = ctx.darken(pawCol, 0.05);
    let clawCol = ctx.darken(pawCol, 0.18);
    if (species === 'lion') clawCol = '#ede4cf';
    else if (species === 'raccoon') clawCol = '#2a2428';
    const cuffCol = spec?.zones?.belly || ctx.lighten(pawCol, 0.16);

    for (const leg of [limbs?.legL, limbs?.legR]) {
        if (!leg) continue;
        leg.add(ctx.box(0.13 * legRatio, 0.16, 0.12, pawCol, 0, -1.316, 0.405));
        leg.add(ctx.box(0.12 * legRatio, 0.14, 0.1, outerCol, -0.16 * legRatio, -1.324, 0.39));
        leg.add(ctx.box(0.12 * legRatio, 0.14, 0.1, outerCol, 0.16 * legRatio, -1.324, 0.39));
        leg.add(ctx.box(0.06 * legRatio, 0.06, 0.04, clawCol, 0, -1.355, 0.465));
        leg.add(ctx.box(0.055 * legRatio, 0.055, 0.04, clawCol, -0.16 * legRatio, -1.355, 0.445));
        leg.add(ctx.box(0.055 * legRatio, 0.055, 0.04, clawCol, 0.16 * legRatio, -1.355, 0.445));
        leg.add(ctx.box(cuffW, 0.18, cuffD, cuffCol, 0, -1.08, 0.01));
    }
}

/**
 * Add clawed feline/raccoon hand paws & wrist fur tufts when humanoid gloves are skipped.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addHandPaws(limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const species = String(spec?.species ?? c.species ?? '').toLowerCase();
    const { armW } = scale;
    const armRatio = armW / 0.5;
    const furCol = spec?.zones?.belly || ctx.lighten(c.skin || '#8a5a2a', 0.14);
    const clawCol = species === 'lion' ? '#ede4cf' : '#2a2428';
    const clawZ = 0.03 + armW * 0.36;
    const clawSpread = 0.12 * armRatio;

    for (const [arm, side] of [[limbs?.armL, -1], [limbs?.armR, 1]]) {
        if (!arm) continue;
        arm.add(ctx.box(armW + 0.08, 0.09, armW + 0.08, furCol, 0, -0.84, 0));
        const handX = side * 0.06;
        arm.add(ctx.rotBox(ctx.box(0.06 * armRatio, 0.11, 0.06 * armRatio, clawCol, handX, -1.21, clawZ), [0.16, 0, 0]));
        arm.add(ctx.rotBox(ctx.box(0.055 * armRatio, 0.1, 0.055 * armRatio, clawCol, handX - clawSpread, -1.2, clawZ - 0.015), [0.16, 0, 0]));
        arm.add(ctx.rotBox(ctx.box(0.055 * armRatio, 0.1, 0.055 * armRatio, clawCol, handX + clawSpread, -1.2, clawZ - 0.015), [0.16, 0, 0]));
    }
}

/**
 * Add folded boot cuffs and heavy soles to legs.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} colors
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addBoots(limbs, colors, scale, ctx) {
    const { bz, legW } = scale;
    const soleW = legW * 1.15;
    const cuffW = legW * 1.08;
    const cuffD = Math.max(0.8 * bz, legW) + 0.07;
    const bootCol = colors.shoes || '#4a2c14';
    const cuffCol = ctx.lighten(bootCol, 0.1);
    const soleCol = ctx.darken(bootCol, 0.15);
    const legSpecs = [
        { leg: limbs?.legL, side: -1 },
        { leg: limbs?.legR, side: 1 },
    ];

    for (const { leg, side } of legSpecs) {
        if (!leg) continue;
        leg.add(ctx.box(legW * 1.04, 0.24, cuffD, bootCol, 0, -1.02, 0.01));
        leg.add(ctx.box(cuffW, 0.18, cuffD + 0.05, cuffCol, 0, -1.08, 0.02));
        leg.add(ctx.box(0.05, 0.07, 0.1, '#d8b040', side * (cuffW * 0.5 + 0.012), -1.08, 0.02));
        leg.add(ctx.box(soleW, 0.08, 0.75, soleCol, 0, -1.356, 0.05));
    }
}

/**
 * Dispatch footwear shell creation based on tier and shoes_style.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addFootwear(limbs, spec, scale, ctx) {
    const tier = spec?.tier ?? 'minimum';
    const c = spec?.colors ?? {};
    const species = String(spec?.species ?? c.species ?? '').toLowerCase();
    const shoesStyle = (c.shoes_style ?? spec?.shoes_style ?? '').toLowerCase();
    const isPawSpecies = species === 'lion' || species === 'raccoon';

    if (shoesStyle === 'hooves' || shoesStyle.includes('hoof')) {
        _addHooves(limbs, spec, scale, ctx);
        return;
    }
    if (shoesStyle === 'paws' || shoesStyle.includes('paw') || (!shoesStyle && isPawSpecies)) {
        _addPaws(limbs, spec, scale, ctx);
        return;
    }
    if (tier === 'minimum') return;

    if (shoesStyle === 'sneakers' || shoesStyle.includes('sneaker')) {
        _addSneakers(limbs, c, scale, ctx);
    } else if (shoesStyle === 'boots' || shoesStyle.includes('boot')) {
        _addBoots(limbs, c, scale, ctx);
    }
}

/**
 * Resolve glove leather/gauntlet base color from accessories or outfit palette.
 * @param {Record<string, any>} spec
 * @param {string} outfit
 * @param {VoxelCtx} ctx
 * @returns {string}
 */
function _resolveGloveColor(spec, outfit, ctx) {
    const accs = Array.isArray(spec?.accessories) ? spec.accessories : [];
    const gloveAcc = accs.find(a => (typeof a === 'object' && a?.type?.toLowerCase() === 'gloves'));
    if (gloveAcc?.color) return gloveAcc.color;
    const c = spec?.colors ?? {};
    if (outfit.includes('armor') || outfit.includes('knight')) {
        return ctx.darken(c.armor || c.accent || '#8c96a4', 0.12);
    }
    if (c.gloves) return c.gloves;
    if (c.shoes && c.shoes !== c.skin) return ctx.darken(c.shoes, 0.04);
    return '#3e2a1c';
}

/**
 * Add high-tier 3D sculpted cuffed gloves (or clawed paws for pawed species/monsters).
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addSculptedGloves(limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const outfit = (c.outfit_style ?? spec?.outfit_style ?? '').toLowerCase();
    const shoesStyle = (c.shoes_style ?? spec?.shoes_style ?? '').toLowerCase();
    const species = String(spec?.species ?? c.species ?? '').toLowerCase();
    const hasPaws = shoesStyle === 'paws' || shoesStyle.includes('paw');
    const isPawSpecies = species === 'lion' || species === 'raccoon';

    if (spec?.template === 'monster') return;
    if (hasPaws || (!shoesStyle && isPawSpecies)) {
        _addHandPaws(limbs, spec, scale, ctx);
        return;
    }
    if (!outfit && !c.shirt) return;

    const { armW } = scale;
    const armRatio = armW / 0.5;
    const gloveCol = _resolveGloveColor(spec, outfit, ctx);
    const fingerCol = ctx.darken(gloveCol, 0.09);
    const cuffRimCol = ctx.lighten(gloveCol, 0.14);
    const palmW = armW * 1.04;
    const armSpecs = [
        { arm: limbs?.armL, side: -1 },
        { arm: limbs?.armR, side: 1 },
    ];

    for (const { arm, side } of armSpecs) {
        if (!arm) continue;
        // Two-step cuffed wrist ridge sitting above the hand
        arm.add(ctx.box(armW + 0.09, 0.105, armW + 0.09, gloveCol, 0, -0.855, 0));
        arm.add(ctx.box(armW + 0.115, 0.055, armW + 0.115, cuffRimCol, 0, -0.798, 0));

        const handGroup = new ctx.THREE.Group();
        handGroup.position.set(side * 0.06 * armRatio, -1.05, 0.03);
        handGroup.rotation.set(0.05, -side * 0.07, -side * 0.05);

        handGroup.add(ctx.box(palmW, 0.24, palmW, gloveCol, 0, 0.025, 0));
        handGroup.add(ctx.box(armW * 0.96, 0.105, 0.12 * armRatio, fingerCol, 0, -0.095, armW * 0.39));

        for (const fi of [-1, 0, 1]) {
            const finger = ctx.box(armW * 0.25, 0.115, 0.11 * armRatio, fingerCol, fi * armW * 0.31, -0.155, armW * 0.23);
            handGroup.add(ctx.rotBox(finger, [0.35, 0, 0]));
        }

        const thumbBase = ctx.box(0.13 * armRatio, 0.125, 0.145 * armRatio, gloveCol, -side * armW * 0.46, -0.02, armW * 0.33);
        handGroup.add(ctx.rotBox(thumbBase, [0.18, -side * 0.22, side * 0.15]));
        const thumbTip = ctx.box(0.11 * armRatio, 0.095, 0.105 * armRatio, fingerCol, -side * armW * 0.4, -0.085, armW * 0.46);
        handGroup.add(ctx.rotBox(thumbTip, [0.42, -side * 0.28, 0]));

        arm.add(handGroup);
    }
}

/**
 * Add leg relief respecting armored greaves/knee-cops vs casual cargo pockets.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} colors
 * @param {NormalizedScale} scale
 * @param {boolean} isArmor
 * @param {VoxelCtx} ctx
 */
function _addLegRelief(limbs, colors, scale, isArmor, ctx) {
    const { bz, legW } = scale;
    const legSpecs = [
        { leg: limbs?.legL, side: -1, kneeY: -0.61 },
        { leg: limbs?.legR, side: 1, kneeY: -0.65 },
    ];
    if (isArmor) {
        const plateCol = colors.armor || colors.accent || '#8c96a4';
        const plateDark = ctx.darken(plateCol, 0.14);
        const plateLight = ctx.lighten(plateCol, 0.1);
        for (const { leg, kneeY } of legSpecs) {
            if (!leg) continue;
            leg.add(ctx.box(legW * 0.72, 0.16, 0.055, plateLight, 0, kneeY, 0.4 * bz + 0.024));
            leg.add(ctx.box(legW + 0.04, 0.06, 0.8 * bz + 0.04, plateDark, 0, -0.34, 0));
        }
        return;
    }

    const pantsCol = colors.pants || '#6a4a9a';
    const pantDark = ctx.darken(pantsCol, 0.08);
    const pantLight = ctx.lighten(pantsCol, 0.08);
    for (const { leg, side, kneeY } of legSpecs) {
        if (!leg) continue;
        const pocketX = side * (legW * 0.5 + 0.025);
        leg.add(ctx.box(0.07, 0.26, Math.min(0.28, 0.45 * bz), pantDark, pocketX, -0.44, 0.02));
        leg.add(ctx.box(0.075, 0.07, Math.min(0.3, 0.48 * bz), pantLight, side * (legW * 0.5 + 0.032), -0.32, 0.02));
        leg.add(ctx.box(legW * 0.56, 0.13, 0.045, pantDark, 0, kneeY, 0.4 * bz + 0.02));
    }
}

/**
 * Add high-tier cargo pockets/greaves, optional belt hip pouch, collar seam relief, and sleeve trim.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addHighClothingRelief(group, limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const { bx, bz, shoulderScale, armW, hasShell } = scale;
    const shoulderBx = bx * shoulderScale;
    const chestFrontZ = bz * 0.5;
    const outfit = (c.outfit_style ?? spec?.outfit_style ?? '').toLowerCase();
    const isArmor = outfit.includes('armor') || outfit.includes('knight');
    const isJacket = outfit.includes('jacket') || outfit.includes('coat');

    _addLegRelief(limbs, c, scale, isArmor, ctx);

    if (_hasBeltAccessory(spec)) {
        _addBeltHipPouch(group, _resolveBeltColor(spec), scale, ctx);
    }

    // Collar seam relief tabs on casual/tunic styles anchored cleanly to chestFrontZ
    if (!isArmor && !isJacket) {
        const seamCol = ctx.lighten(c.shirt || '#35b3cc', 0.16);
        const seamZ = chestFrontZ + (hasShell ? 0.028 : 0.026);
        for (const side of [-1, 1]) {
            group.add(ctx.box(shoulderBx * 0.18, 0.055, 0.04, seamCol, side * shoulderBx * 0.31, 1.94, seamZ));
        }
    }

    // Clean wrapped upper-arm pocket/cuff stripe on sleeved casual outfits (no stray outer arm dots)
    const hasSleeves = !isArmor && (hasShell || outfit.includes('suspender') || Boolean(c.shirt));
    if (hasSleeves && limbs?.armL) {
        const sleeveW = armW + 0.045;
        const stripeCol = ctx.darken(c.jacket || c.coat || c.shirt || '#4a5a7a', 0.12);
        limbs.armL.add(ctx.box(sleeveW + 0.022, 0.065, sleeveW + 0.022, stripeCol, 0, -0.33, 0));
    }
}

/**
 * Add a glowing visor bar and recessed dark bezel onto the head group.
 * @param {any} target
 * @param {Record<string, any>} colors
 * @param {VoxelCtx} ctx
 */
function _addRobotVisor(target, colors, ctx) {
    const visorColor = colors.eye || '#44ddff';
    target.add(ctx.box(0.84, 0.22, 0.04, '#2a303c', 0, 2.72, 0.495));
    target.add(ctx.glowBox(0.76, 0.15, 0.05, visorColor, 0, 2.72, 0.52, { intensity: 1.5 }));
}

/**
 * Add monster brow ridge (cleanly below short bangs), bold Orc shoulder spikes/pauldrons,
 * and tough clawed gauntlets/knuckles scaled to armW.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addMonsterDetails(group, limbs, spec, scale, ctx) {
    const colors = spec?.colors ?? {};
    const headTarget = limbs?.headGroup ?? group;
    const browCol = ctx.darken(colors.skin || '#5a7a4a', 0.14);
    const hornCol = colors.accent || '#d8ccb8';
    const clawCol = ctx.darken(hornCol, 0.12);
    const ironCol = ctx.darken(colors.armor || '#48403c', 0.12);
    const ironDark = ctx.darken(ironCol, 0.16);
    const { armW, headW, headH } = scale;
    const armRatio = armW / 0.5;
    const hornScaleH = Math.max(0.85, armRatio);
    const hasShoulderPad = _hasShoulderPadAccessory(spec);
    const headY = ctx.Y?.HEAD ?? _DEFAULT_Y.HEAD;

    if ((colors?.hair_style ?? '').toLowerCase() !== 'hooded') {
        const browY = headY + 0.21 * headH;
        for (const side of [-1, 1]) {
            const brow = ctx.box(0.28 * headW, 0.055, 0.06, browCol, side * 0.21 * headW, browY, 0.515);
            headTarget.add(ctx.rotBox(brow, [0.04, 0, side * 0.1]));
        }
    }

    const clawZ = 0.03 + armW * 0.36;
    const clawSpread = 0.13 * armRatio;
    for (const [arm, side] of [[limbs?.armL, -1], [limbs?.armR, 1]]) {
        if (!arm) continue;
        if (!hasShoulderPad) {
            arm.add(ctx.box(armW * 1.16, 0.16 * hornScaleH, armW * 1.16, ironCol, side * armW * 0.08, 0.01, 0));
            arm.add(ctx.box(armW * 1.06, 0.07 * hornScaleH, armW * 1.06, ironDark, side * armW * 0.08, -0.1, 0));
        }

        const mainHorn = ctx.box(0.15 * armRatio, 0.3 * hornScaleH, 0.15 * armRatio, hornCol, side * armW * 0.44, 0.15, 0);
        arm.add(ctx.rotBox(mainHorn, [0, 0, -side * 0.4]));
        const frontSpike = ctx.box(0.1 * armRatio, 0.19 * hornScaleH, 0.1 * armRatio, clawCol, side * armW * 0.38, 0.07, armW * 0.26);
        arm.add(ctx.rotBox(frontSpike, [0.24, 0, -side * 0.52]));
        const backSpike = ctx.box(0.1 * armRatio, 0.2 * hornScaleH, 0.1 * armRatio, clawCol, side * armW * 0.4, 0.05, -armW * 0.26);
        arm.add(ctx.rotBox(backSpike, [-0.24, 0, -side * 0.54]));

        // Clawed wrist bracer & tough knuckle guards + 3 sharp claws
        arm.add(ctx.box(armW + 0.09, 0.14, armW + 0.09, ironDark, 0, -0.86, 0));
        arm.add(ctx.box(armW + 0.11, 0.05, armW + 0.11, ironCol, 0, -0.8, 0));
        const handX = side * 0.06;
        arm.add(ctx.box(armW * 0.86, 0.1, 0.065 * armRatio, ironDark, handX, -1.07, 0.03 + armW * 0.46));
        for (const ki of [-1, 0, 1]) {
            arm.add(ctx.box(0.05 * armRatio, 0.05, 0.045, hornCol, handX + ki * clawSpread, -1.07, 0.03 + armW * 0.5));
        }
        arm.add(ctx.rotBox(ctx.box(0.07 * armRatio, 0.14, 0.07 * armRatio, clawCol, handX, -1.23, clawZ), [0.18, 0, 0]));
        arm.add(ctx.rotBox(ctx.box(0.06 * armRatio, 0.12, 0.06 * armRatio, clawCol, handX - clawSpread, -1.22, clawZ - 0.02), [0.18, 0, 0]));
        arm.add(ctx.rotBox(ctx.box(0.06 * armRatio, 0.12, 0.06 * armRatio, clawCol, handX + clawSpread, -1.22, clawZ - 0.02), [0.18, 0, 0]));
    }
}

/**
 * Dispatch tier-aware 3D clothing shell or stylized tunic fallback.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _applyTierOutfitLayer(group, limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const outfit = (c.outfit_style ?? spec?.outfit_style ?? '').toLowerCase();

    if (outfit === 'open_jacket' || outfit === 'coat' || outfit.includes('coat') || outfit.includes('jacket')) {
        _addOpenJacket(group, limbs, spec, scale, ctx);
    } else if (outfit === 'suspenders' || outfit.includes('suspender')) {
        _addSuspenders(group, c, scale, ctx);
    } else if (outfit === 'armor' || outfit === 'knight' || outfit.includes('armor') || outfit.includes('knight')) {
        _addArmorOutfit(group, limbs, spec, scale, ctx);
    } else if (outfit === 'hoodie' || outfit === 'tunic' || outfit.includes('hoodie') || outfit.includes('tunic')) {
        _addHoodieOrTunic(group, limbs, spec, scale, outfit.includes('hoodie'), ctx);
    } else {
        _addStylizedTunicDetails(group, limbs, spec, scale, ctx);
    }
}

/**
 * Add layered 3D outfit shells, footwear details, high-tier collectibles, and template accents.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {BodyScale} bodyScale
 * @param {VoxelCtx} ctx
 */
export function addOutfitShells(group, limbs, spec, bodyScale, ctx) {
    const scale = _normalizeScale(bodyScale);
    const c = spec?.colors ?? {};
    const tier = spec?.tier ?? 'minimum';

    if (tier !== 'minimum') {
        _applyTierOutfitLayer(group, limbs, spec, scale, ctx);
    }
    if (tier === 'high') {
        _addSculptedGloves(limbs, spec, scale, ctx);
        _addHighClothingRelief(group, limbs, spec, scale, ctx);
    }

    _addFootwear(limbs, spec, scale, ctx);

    if (spec?.template === 'robot') {
        _addRobotVisor(limbs?.headGroup ?? group, c, ctx);
    } else if (spec?.template === 'monster') {
        _addMonsterDetails(group, limbs, spec, scale, ctx);
    }
}

// ─── Character poses & idle motion ────────────────────────────────────────

/**
 * Apply hero stance and breathing bob (never dipping below baseY).
 * @param {any} charGroup
 * @param {CharacterLimbs} limbs
 * @param {number} t
 * @param {number} baseY
 */
function _poseHero(charGroup, limbs, t, baseY) {
    charGroup.position.y = baseY + 0.022 + (Math.sin(t * 0.9) * 0.5 + 0.5) * 0.022;
    charGroup.rotation.x = 0;
    const swing = Math.sin(t * 0.9) * 0.08;
    if (limbs.armL) { limbs.armL.rotation.x = -swing; limbs.armL.rotation.z = -0.07; }
    if (limbs.armR) { limbs.armR.rotation.x = swing; limbs.armR.rotation.z = 0.07; }
    if (limbs.legL) { limbs.legL.rotation.x = swing * 0.35; limbs.legL.rotation.z = -0.03; }
    if (limbs.legR) { limbs.legR.rotation.x = -swing * 0.35; limbs.legR.rotation.z = 0.03; }
}

/**
 * Apply dynamic action stance with forward lean and arm/leg stride.
 * @param {any} charGroup
 * @param {CharacterLimbs} limbs
 * @param {number} t
 * @param {number} baseY
 */
function _poseAction(charGroup, limbs, t, baseY) {
    charGroup.position.y = baseY + 0.082 + (Math.sin(t * 1.6) * 0.5 + 0.5) * 0.018;
    charGroup.rotation.x = 0.07;
    const pulse = Math.sin(t * 1.6) * 0.06;
    if (limbs.armR) { limbs.armR.rotation.x = -0.55 + pulse; limbs.armR.rotation.z = 0.09; }
    if (limbs.armL) { limbs.armL.rotation.x = 0.35 - pulse; limbs.armL.rotation.z = -0.09; }
    if (limbs.legL) { limbs.legL.rotation.x = -0.22; limbs.legL.rotation.z = -0.04; }
    if (limbs.legR) { limbs.legR.rotation.x = 0.22; limbs.legR.rotation.z = 0.04; }
}

/**
 * Apply lifted angelic hover pose with poised arms, dangling feet, and wing flap.
 * @param {any} charGroup
 * @param {CharacterLimbs} limbs
 * @param {number} t
 * @param {number} baseY
 */
function _poseFloating(charGroup, limbs, t, baseY) {
    charGroup.position.y = baseY + 0.35 + Math.sin(t * 1.4) * 0.08;
    charGroup.rotation.x = 0.03;
    const sway = Math.sin(t * 1.4) * 0.05;
    if (limbs.armL) { limbs.armL.rotation.x = -sway; limbs.armL.rotation.z = -0.18; }
    if (limbs.armR) { limbs.armR.rotation.x = sway; limbs.armR.rotation.z = 0.18; }
    if (limbs.legL) { limbs.legL.rotation.x = 0.16 + sway * 0.6; limbs.legL.rotation.z = -0.04; }
    if (limbs.legR) { limbs.legR.rotation.x = 0.24 - sway * 0.6; limbs.legR.rotation.z = 0.04; }
}

/**
 * Apply upright relaxed breathing and subtle limb sway.
 * @param {any} charGroup
 * @param {CharacterLimbs} limbs
 * @param {number} t
 * @param {number} baseY
 */
function _poseRelaxed(charGroup, limbs, t, baseY) {
    charGroup.position.y = baseY + 0.016 + (Math.sin(t * 0.7) * 0.5 + 0.5) * 0.015;
    charGroup.rotation.x = 0;
    const sway = Math.sin(t * 0.7) * 0.05;
    if (limbs.armL) { limbs.armL.rotation.x = -sway; limbs.armL.rotation.z = -0.04; }
    if (limbs.armR) { limbs.armR.rotation.x = sway; limbs.armR.rotation.z = 0.04; }
    if (limbs.legL) { limbs.legL.rotation.x = sway * 0.3; limbs.legL.rotation.z = -0.02; }
    if (limbs.legR) { limbs.legR.rotation.x = -sway * 0.3; limbs.legR.rotation.z = 0.02; }
}

/**
 * Animate optional wing pivots swept cleanly back behind shoulders/arms.
 * @param {CharacterLimbs} limbs
 * @param {string} pose
 * @param {number} t
 */
function _applyWingPose(limbs, pose, t) {
    if (!limbs.wingL && !limbs.wingR) return;
    const isFloat = pose === 'floating';
    const angle = isFloat ? 0.42 + Math.sin(t * 1.8) * 0.12 : 0.4 + Math.sin(t * 0.9) * 0.04;
    if (limbs.wingL) limbs.wingL.rotation.y = -angle;
    if (limbs.wingR) limbs.wingR.rotation.y = angle;
}

/**
 * Pose the character group and its limbs without modifying charGroup.rotation.y.
 * @param {any} charGroup
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {number} t
 * @param {number} baseY
 */
export function applyCharacterPose(charGroup, limbs, spec, t, baseY) {
    if (!charGroup) return;
    const l = limbs ?? {};
    const pose = (spec?.pose ?? 'hero').toLowerCase();
    const time = Number.isFinite(t) ? t : 0;
    const y0 = Number.isFinite(baseY) ? baseY : -0.3;

    if (pose === 'action') {
        _poseAction(charGroup, l, time, y0);
    } else if (pose === 'floating') {
        _poseFloating(charGroup, l, time, y0);
    } else if (pose === 'relaxed') {
        _poseRelaxed(charGroup, l, time, y0);
    } else {
        _poseHero(charGroup, l, time, y0);
    }
    _applyWingPose(l, pose, time);
}

// ─── 3D Diorama Base-Plate & Scene Props ──────────────────────────────────

/**
 * Normalize spec.backdrop into 0–2 non-empty lowercase element strings.
 * @param {unknown} rawBackdrop
 * @returns {string[]}
 */
function _parseBackdropNames(rawBackdrop) {
    let rawList = [];
    if (Array.isArray(rawBackdrop)) {
        rawList = rawBackdrop.slice(0, 2);
    } else if (rawBackdrop) {
        rawList = [String(rawBackdrop)];
    }
    return rawList
        .map(r => String(r).toLowerCase().trim())
        .filter(n => n && n !== 'none' && n !== 'floor');
}

/**
 * Check whether a scene string consists strictly of sky/void keywords.
 * @param {string} name
 * @returns {boolean}
 */
function _isSkyOnlyElement(name) {
    if (_SKY_ONLY.has(name)) return true;
    const tokens = name.split(/\s+/).filter(Boolean);
    return tokens.length > 0 && tokens.every(tok => _SKY_ONLY.has(tok));
}

/**
 * Resolve top, rim, and tile accent colors for a ground theme keyword.
 * @param {string} name
 * @returns {{ top: string, rim: string, accent: string }}
 */
function _dioramaColors(name) {
    for (const theme of _GROUND_THEMES) {
        if (theme.rx.test(name)) return theme;
    }
    return { top: '#4a4c56', rim: '#2c2e36', accent: '#606472' };
}

/**
 * Build the bevel-edged 3D diorama base-plate with top surface at y = -0.90.
 * @param {any} group
 * @param {{ top: string, rim: string, accent: string }} palette
 * @param {VoxelCtx} ctx
 */
function _addBasePlate(group, palette, ctx) {
    // Top plate (top plane strictly at y = -0.90)
    group.add(ctx.box(5.4, 0.24, 4.8, palette.top, 0, -1.02, 0));
    // Chamfered darker earth/stone base rim overlapping top plate (maxY = -1.138 vs -1.140)
    group.add(ctx.box(5.7, 0.22, 5.1, palette.rim, 0, -1.248, 0));

    // Stepped bevel trim collar + chunky corner accent blocks + outer corner tiles
    const cornerDark = ctx.darken(palette.rim, 0.08);
    const tileCols = [palette.accent, ctx.darken(palette.top, 0.08)];
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            group.add(ctx.box(0.62, 0.16, 0.62, cornerDark, sx * 2.55, -1.13, sz * 2.25));
            group.add(ctx.box(0.42, 0.035, 0.42, tileCols[0], sx * 2.25, -0.8825, sz * 1.95));
            group.add(ctx.box(0.3, 0.024, 0.3, tileCols[1], sx * 1.72, -0.888, sz * 2.08));
        }
    }
}

/**
 * Build a chunky layered voxel tree resting on y = -0.90.
 * @param {any} group
 * @param {{ x: number, z: number, trunkH: number, palette: string[], bark: string }} cfg
 * @param {VoxelCtx} ctx
 */
function _addVoxelTree(group, cfg, ctx) {
    const { x, z, trunkH, palette, bark } = cfg;
    const trunkTop = -0.76 + trunkH;
    group.add(ctx.box(0.54, 0.14, 0.54, bark, x, -0.832, z));
    group.add(ctx.box(0.36, trunkH, 0.36, bark, x, -0.76 + trunkH * 0.5, z));
    group.add(ctx.box(1.26, 0.56, 1.26, palette[0], x, trunkTop + 0.14, z));
    group.add(ctx.box(0.94, 0.52, 0.94, palette[1], x, trunkTop + 0.62, z));
    group.add(ctx.box(0.56, 0.42, 0.56, palette[2], x, trunkTop + 1.02, z));
}

/**
 * Add forest trees at corners plus voxel grass and flower tufts.
 * @param {any} group
 * @param {VoxelCtx} ctx
 */
function _addForestDiorama(group, ctx) {
    const greens = ['#2d6a2d', '#3a7e34', '#1e4e1e'];
    _addVoxelTree(group, { x: -2.1, z: -1.7, trunkH: 1.02, palette: greens, bark: '#5c3a1e' }, ctx);
    _addVoxelTree(group, { x: 2.1, z: -1.7, trunkH: 1.16, palette: greens, bark: '#5c3a1e' }, ctx);
    _addVoxelTree(group, { x: -1.5, z: 1.4, trunkH: 0.64, palette: greens, bark: '#5c3a1e' }, ctx);

    /** @type {Array<[number, number, string]>} */
    const tufts = [
        [-2.2, 0.55, '#e85060'],
        [2.1, 0.95, '#f0d040'],
        [1.75, -0.85, '#70a8e8'],
        [-1.15, -1.95, '#f08840'],
    ];
    for (const [tx, tz, flowerCol] of tufts) {
        group.add(ctx.box(0.18, 0.14, 0.18, '#3d742b', tx, -0.831, tz));
        group.add(ctx.box(0.1, 0.12, 0.1, '#4c8e36', tx + 0.08, -0.815, tz - 0.06));
        group.add(ctx.box(0.12, 0.1, 0.12, flowerCol, tx, -0.71, tz));
    }
}

/**
 * Add autumn trees, ground leaf scatter, and 6 gently floating voxel leaves.
 * @param {any} group
 * @param {VoxelCtx} ctx
 * @param {StageRefs} stageRefs
 */
function _addAutumnDiorama(group, ctx, stageRefs) {
    const trees = [
        { x: -2.1, z: -1.7, trunkH: 1.02, idx: 0 },
        { x: 2.1, z: -1.7, trunkH: 1.12, idx: 1 },
        { x: -1.5, z: 1.4, trunkH: 0.66, idx: 2 },
    ];
    for (const t of trees) {
        const cap = _AUTUMN_PALETTE[t.idx % _AUTUMN_PALETTE.length];
        const pal = [cap, ctx.lighten(cap, 0.08), ctx.darken(cap, 0.08)];
        _addVoxelTree(group, { x: t.x, z: t.z, trunkH: t.trunkH, palette: pal, bark: '#4a2e14' }, ctx);
    }

    /** @type {Array<[string, number, number, number]>} */
    const scatter = [
        ['#d86020', -1.8, 0.55, 0.3],
        ['#b83018', -0.95, 1.85, -0.4],
        ['#e8a020', 1.4, 1.5, 0.7],
        ['#d86020', 1.95, 0.4, 0.2],
        ['#b83018', 1.6, -1.1, -0.5],
        ['#e8a020', -1.25, -1.9, 0.8],
    ];
    for (const [col, lx, lz, ry] of scatter) {
        group.add(ctx.rotBox(ctx.box(0.22, 0.03, 0.18, col, lx, -0.884, lz), [0, ry, 0]));
    }

    /** @type {Array<[string, number, number, number]>} */
    const floating = [
        ['#d86020', -1.45, 1.35, 0.55],
        ['#e8a020', 1.55, 1.85, -0.35],
        ['#b83018', -1.25, 2.35, -1.05],
        ['#e8a020', 1.85, 1.1, 0.95],
        ['#d86020', 1.1, 2.55, -1.25],
        ['#b83018', -1.9, 1.75, -0.65],
    ];
    floating.forEach(([col, x, y, z], i) => {
        const leaf = ctx.rotBox(ctx.box(0.16, 0.04, 0.14, col, x, y, z), [0.22, i * 0.7, 0.18]);
        group.add(leaf);
        stageRefs?.animatedMeshes?.push({ mesh: leaf, baseY: y, phase: i * 1.05 });
    });
}

/**
 * Add stepped stone corner castle battlements/turrets and rear banner poles.
 * @param {any} group
 * @param {VoxelCtx} ctx
 */
function _addCastleDiorama(group, ctx) {
    const stone = '#5a544e';
    const stoneDark = '#443f3b';
    const stoneLight = '#6e6860';

    for (const side of [-1, 1]) {
        const tx = side * 2.15;
        const tz = -1.8;
        // Stepped turret base, shaft, corbel, and 4 corner merlons
        group.add(ctx.box(1.08, 0.32, 1.08, stoneDark, tx, -0.742, tz));
        group.add(ctx.box(0.86, 1.78, 0.86, stone, tx, 0.3, tz));
        group.add(ctx.box(1.02, 0.2, 1.02, stoneLight, tx, 1.28, tz));
        for (const mx of [-0.36, 0.36]) {
            for (const mz of [-0.36, 0.36]) {
                group.add(ctx.box(0.24, 0.28, 0.24, stoneDark, tx + mx, 1.51, tz + mz));
            }
        }
        // Banner pole & crimson/gold pennant beside rear corner
        const bx = side * 1.38;
        const bz = -1.92;
        group.add(ctx.box(0.09, 2.25, 0.09, '#3a2c20', bx, 0.222, bz));
        group.add(ctx.box(0.15, 0.14, 0.15, '#d8b040', bx, 1.42, bz));
        group.add(ctx.box(0.46, 0.06, 0.06, '#5c4a32', bx, 1.24, bz));
        group.add(ctx.box(0.36, 0.76, 0.04, '#a8242c', bx, 0.84, bz + 0.05));
        group.add(ctx.box(0.22, 0.14, 0.05, '#d8b040', bx, 0.44, bz + 0.052));
    }
    // Low stepped parapet ledge connecting back turrets
    group.add(ctx.box(2.2, 0.48, 0.42, stoneDark, 0, -0.662, -2.02));
}

/**
 * Add carved stone dungeon pillar stumps and glowing brazier torches.
 * @param {any} group
 * @param {VoxelCtx} ctx
 * @param {StageRefs} stageRefs
 */
function _addDungeonDiorama(group, ctx, stageRefs) {
    const stone = '#444042';
    const stoneDark = '#2d292c';
    const pillars = [
        { x: -2.05, z: -1.75, h: 1.55, torch: true },
        { x: 2.05, z: -1.75, h: 1.55, torch: true },
        { x: -2.05, z: 1.45, h: 0.78, torch: true },
        { x: 2.05, z: 1.45, h: 0.62, torch: false },
    ];

    pillars.forEach((p, idx) => {
        group.add(ctx.box(0.84, 0.24, 0.84, stoneDark, p.x, -0.782, p.z));
        group.add(ctx.box(0.6, p.h, 0.6, stone, p.x, -0.664 + p.h * 0.5, p.z));
        const topY = -0.664 + p.h;
        group.add(ctx.box(0.74, 0.16, 0.74, stoneDark, p.x, topY + 0.078, p.z));
        if (p.torch) {
            group.add(ctx.box(0.5, 0.16, 0.5, '#242022', p.x, topY + 0.236, p.z));
            const flame = ctx.glowBox(0.24, 0.28, 0.24, '#ff9820', p.x, topY + 0.41, p.z, { intensity: 1.6 });
            const tip = ctx.glowBox(0.14, 0.16, 0.14, '#ffe066', p.x, topY + 0.58, p.z, { intensity: 1.8 });
            group.add(flame);
            group.add(tip);
            stageRefs?.animatedMeshes?.push({ mesh: tip, baseY: topY + 0.58, phase: idx * 1.7 });
        }
    });
}

/**
 * Add recessed translucent blue water tiles, shore rocks, stepping stones, and reeds.
 * @param {any} group
 * @param {VoxelCtx} ctx
 */
function _addLakeDiorama(group, ctx) {
    // Deep riverbed + raised mossy basin rim framing the right side without corner overlap
    group.add(ctx.box(1.48, 0.032, 4.02, '#10304a', 1.75, -0.888, 0));
    group.add(ctx.box(0.26, 0.092, 4.42, '#4c6e34', 0.86, -0.855, 0));
    group.add(ctx.box(0.18, 0.084, 4.42, '#5c7c42', 2.6, -0.86, 0));
    group.add(ctx.box(1.48, 0.08, 0.16, '#5c7c42', 1.74, -0.862, -2.12));
    group.add(ctx.box(1.48, 0.08, 0.16, '#5c7c42', 1.74, -0.862, 2.12));

    // Translucent-look water plane with optional 4-step toon gradient
    const grad = ctx.toonGradient?.();
    const waterMatOpts = {
        color: new ctx.THREE.Color('#1e74b4'),
        transparent: true,
        opacity: 0.78,
        ...(grad ? { gradientMap: grad } : {}),
    };
    const waterMesh = new ctx.THREE.Mesh(
        new ctx.THREE.BoxGeometry(1.46, 0.044, 4.0),
        new ctx.THREE.MeshToonMaterial(waterMatOpts),
    );
    waterMesh.position.set(1.75, -0.858, 0);
    waterMesh.receiveShadow = true;
    group.add(waterMesh);

    // Stepping stones across the water (staggered heights/Y)
    const stones = [
        [0.44, 0.11, 0.42, 1.3, -0.833, 1.05],
        [0.48, 0.12, 0.44, 1.72, -0.826, 0.15],
        [0.42, 0.1, 0.4, 1.48, -0.838, -0.82],
    ];
    ctx.boxes(group, '#747880', stones);

    // Shore boulders (staggered in X, Y, Z, and size to prevent coplanar Box3 planes)
    const rocks = [
        [0.58, 0.4, 0.54, 2.26, -0.695, -1.66],
        [0.42, 0.27, 0.38, 2.04, -0.758, -1.32],
        [0.5, 0.34, 0.48, 2.2, -0.728, 1.56],
    ];
    ctx.boxes(group, '#5a5e66', rocks);

    for (const [rx, rz, h] of [[1.03, -1.45, 0.72], [1.1, -1.22, 0.58], [1.07, 1.38, 0.66]]) {
        group.add(ctx.box(0.06, h, 0.06, '#4c8034', rx, -0.895 + h * 0.5, rz));
        group.add(ctx.box(0.09, 0.16, 0.09, '#6a4020', rx, -0.895 + h - 0.06, rz));
    }
}

/**
 * Add stepped basalt rock outcrops framing back and side corners.
 * @param {any} group
 * @param {VoxelCtx} ctx
 */
function _addCaveDiorama(group, ctx) {
    const rock = '#3c393e';
    const rockDark = '#2a282c';
    const rockLight = '#504d54';

    for (const side of [-1, 1]) {
        const cx = side * 2.1;
        group.add(ctx.box(1.1, 0.65, 1.1, rockDark, cx, -0.577, -1.75));
        group.add(ctx.box(0.84, 0.95, 0.84, rock, cx - side * 0.08, 0.223, -1.8));
        group.add(ctx.box(0.56, 0.75, 0.56, rockLight, cx + side * 0.04, 1.05, -1.85));
        group.add(ctx.box(0.28, 0.46, 0.28, rock, cx - side * 0.06, 1.62, -1.82));
        // Side mid-ground outcrops offset by 0.04 X so outer X never aligns with back outcrops
        group.add(ctx.box(0.76, 0.48, 0.76, rockDark, side * 2.24, -0.662, 1.05));
        group.add(ctx.box(0.48, 0.38, 0.48, rock, side * 2.28, -0.242, 1.1));
    }
}

/**
 * Add dark asphalt/sidewalk curb tiles, corner brick block, and amber streetlamp.
 * @param {any} group
 * @param {string} name
 * @param {VoxelCtx} ctx
 */
function _addCityDiorama(group, name, ctx) {
    // Raised concrete sidewalk curbs abutting cleanly at z = -1.29 without corner overlap
    group.add(ctx.box(5.3, 0.072, 1.05, '#525662', 0, -0.866, -1.82));
    group.add(ctx.box(1.05, 0.072, 3.49, '#525662', -2.125, -0.866, 0.455));

    // Corner brick/concrete block with warm glowing windows
    group.add(ctx.box(1.15, 2.05, 1.05, '#4c3430', -2.05, 0.145, -1.75));
    group.add(ctx.box(1.24, 0.16, 1.14, '#5a5e68', -2.05, 1.24, -1.75));
    group.add(ctx.glowBox(0.26, 0.32, 0.05, '#f0a828', -1.85, 0.55, -1.21, { intensity: 1.3 }));
    group.add(ctx.glowBox(0.26, 0.32, 0.05, '#f0a828', -2.25, -0.1, -1.21, { intensity: 1.3 }));

    if (name.includes('neon')) {
        group.add(ctx.glowBox(0.72, 0.14, 0.06, '#38e8ff', -2.05, 1.02, -1.2, { intensity: 1.5 }));
    }

    // Glowing amber streetlamp at back-right corner
    const lx = 2.08;
    const lz = -1.65;
    group.add(ctx.box(0.32, 0.22, 0.32, '#2a2e36', lx, -0.76, lz));
    group.add(ctx.box(0.12, 2.25, 0.12, '#20242c', lx, 0.38, lz));
    group.add(ctx.box(0.56, 0.1, 0.1, '#20242c', lx - 0.24, 1.46, lz));
    group.add(ctx.box(0.28, 0.08, 0.28, '#161a20', lx - 0.48, 1.41, lz));
    group.add(ctx.glowBox(0.2, 0.24, 0.2, '#ffaa28', lx - 0.48, 1.26, lz, { intensity: 1.6 }));
}

/**
 * Add chunky stepped 3D cloud clusters overhead.
 * @param {any} group
 * @param {boolean} darkSky
 * @param {VoxelCtx} ctx
 */
function _addCloudsDiorama(group, darkSky, ctx) {
    const light = darkSky ? '#2a2c3e' : '#e4e9f2';
    const shade = darkSky ? '#1a1c2a' : '#b8c2d6';
    const clusters = [
        [-2.1, 4.1, -1.2],
        [0.4, 4.4, -1.8],
        [2.2, 4.0, -1.0],
    ];
    for (const [cx, cy, cz] of clusters) {
        group.add(ctx.box(1.45, 0.42, 0.78, light, cx, cy, cz));
        group.add(ctx.box(0.95, 0.36, 0.64, shade, cx - 0.58, cy - 0.18, cz + 0.05));
        group.add(ctx.box(0.9, 0.38, 0.62, light, cx + 0.55, cy - 0.14, cz - 0.04));
        group.add(ctx.box(0.76, 0.28, 0.52, light, cx + 0.05, cy + 0.26, cz));
    }
}

/**
 * Add glowing crystal or ember spire corner accents for elemental/fantasy keywords.
 * @param {any} group
 * @param {string} spireCol
 * @param {string} baseRockCol
 * @param {VoxelCtx} ctx
 */
function _addCrystalCorners(group, spireCol, baseRockCol, ctx) {
    for (const side of [-1, 1]) {
        const cx = side * 2.08;
        const cz = -1.72;
        group.add(ctx.box(0.84, 0.34, 0.84, baseRockCol, cx, -0.732, cz));
        group.add(ctx.rotBox(ctx.glowBox(0.32, 0.88, 0.32, spireCol, cx, -0.18, cz, { intensity: 1.5 }), [0.08, 0.25, -side * 0.12]));
        group.add(ctx.rotBox(ctx.glowBox(0.2, 0.54, 0.2, spireCol, cx - side * 0.24, -0.37, cz + 0.22, { intensity: 1.3 }), [-0.14, -0.2, side * 0.18]));
    }
}

/**
 * Render themed corner accents for free-text scenes (fire, ice, magic, gold, etc.).
 * @param {any} group
 * @param {string} name
 * @param {VoxelCtx} ctx
 */
function _addThemedGenericDiorama(group, name, ctx) {
    if (/city|urban|downtown|street|neon/.test(name)) {
        _addCityDiorama(group, name, ctx);
    } else if (/fire|lava|volcano|hell|inferno/.test(name)) {
        _addCrystalCorners(group, '#ff5510', '#261414', ctx);
        group.add(ctx.glowBox(0.7, 0.04, 0.22, '#ff6818', -1.45, -0.878, 1.35, { intensity: 1.4 }));
    } else if (/ice|snow|frozen|tundra|arctic/.test(name)) {
        _addCrystalCorners(group, '#88e8ff', '#7498b4', ctx);
    } else if (/magic|arcane|myst|ruin/.test(name)) {
        _addCrystalCorners(group, '#b055ff', '#322648', ctx);
    } else if (/gold|throne|palace|royal/.test(name)) {
        _addCrystalCorners(group, '#ffd440', '#5a4418', ctx);
    } else if (!_isSkyOnlyElement(name)) {
        for (const side of [-1, 1]) {
            group.add(ctx.box(0.7, 0.38, 0.7, '#4c4e58', side * 2.05, -0.712, -1.7));
            group.add(ctx.box(0.44, 0.34, 0.44, '#606470', side * 2.05, -0.354, -1.7));
        }
    }
}

/**
 * Render a named or free-text diorama scene element onto the diorama group.
 * @param {any} group
 * @param {string} name
 * @param {VoxelCtx} ctx
 * @param {StageRefs} stageRefs
 */
function _renderSceneTheme(group, name, ctx, stageRefs) {
    if (name === 'forest') {
        _addForestDiorama(group, ctx);
    } else if (name === 'autumn' || name === 'fall') {
        _addAutumnDiorama(group, ctx, stageRefs);
    } else if (name === 'castle') {
        _addCastleDiorama(group, ctx);
    } else if (name === 'dungeon') {
        _addDungeonDiorama(group, ctx, stageRefs);
    } else if (name === 'lake') {
        _addLakeDiorama(group, ctx);
    } else if (name === 'cave') {
        _addCaveDiorama(group, ctx);
    } else if (name === 'clouds' || name === 'sky') {
        _addCloudsDiorama(group, false, ctx);
    } else if (_isSkyOnlyElement(name)) {
        _addCloudsDiorama(group, true, ctx);
    } else {
        _addThemedGenericDiorama(group, name, ctx);
    }
}

const _AUTO_BACKDROP_BY_LIGHTING = {
    dramatic: 'dungeon',
    eerie: 'cave',
    warm: 'autumn',
    cool: 'lake',
};

const _MOTE_THEMES = [
    { rx: /dungeon|fire|lava|volcano|hell|inferno/, cols: ['#ff8820', '#ffb830', '#ff5818'], flat: false },
    { rx: /cave|magic|arcane|myst|eerie/, cols: ['#66ffaa', '#a878ff', '#88ffee'], flat: false },
    { rx: /lake|ocean|sea|river|beach|water|ice|snow/, cols: ['#88e8ff', '#c8f4ff', '#68c8f0'], flat: false },
    { rx: /forest|field|meadow|outdoor|plain/, cols: ['#d8f488', '#f8d868', '#f2a8b8'], flat: true },
    { rx: /castle|gold|throne|palace|royal/, cols: ['#ffe070', '#f4c040', '#fff0a8'], flat: false },
];

/**
 * Pick a default diorama scene matching the lighting preset for medium/high tiers.
 * @param {Record<string, any>} spec
 * @returns {string[]}
 */
function _autoBackdropForLighting(spec) {
    const lighting = (spec?.lighting ?? 'standard').toLowerCase();
    return [_AUTO_BACKDROP_BY_LIGHTING[lighting] ?? 'forest'];
}

/**
 * Spawn 6 ambient floating light motes, ember sparks, or falling petals on high-tier dioramas.
 * @param {any} group
 * @param {string[]} names
 * @param {VoxelCtx} ctx
 * @param {StageRefs} stageRefs
 */
function _addAmbientFloatingMotes(group, names, ctx, stageRefs) {
    if (names.some(n => n === 'autumn' || n === 'fall')) return;
    const joined = names.join(' ');
    const theme = _MOTE_THEMES.find(t => t.rx.test(joined))
        ?? { cols: ['#ffe89a', '#a8e4ff', '#ffd080'], flat: false };

    /** @type {Array<[number, number, number]>} */
    const spots = [
        [-1.55, 1.15, 0.75],
        [1.65, 1.75, -0.45],
        [-1.35, 2.25, -1.1],
        [1.85, 0.95, 0.95],
        [1.25, 2.45, -1.3],
        [-1.85, 1.55, -0.55],
    ];
    spots.forEach(([x, y, z], i) => {
        const col = theme.cols[i % theme.cols.length];
        const raw = theme.flat
            ? ctx.box(0.11, 0.035, 0.09, col, x, y, z)
            : ctx.glowBox(0.075, 0.075, 0.075, col, x, y, z, { intensity: 1.25 });
        const mote = ctx.rotBox(raw, [0.28, i * 0.8, 0.22]);
        group.add(mote);
        stageRefs?.animatedMeshes?.push({ mesh: mote, baseY: y, phase: i * 1.05 });
    });
}

/**
 * Build either a ground grid (minimum) or a bevel-edged 3D diorama
 * base-plate with corner props and optional animated elements.
 * @param {Record<string, any>} spec
 * @param {VoxelCtx} ctx
 * @param {StageRefs} stageRefs
 * @returns {any}
 */
export function buildDioramaBackdrop(spec, ctx, stageRefs) {
    if (stageRefs) {
        stageRefs.gridHelper = null;
        stageRefs.animatedMeshes = [];
        stageRefs.hasGroundPlate = false;
    }

    const group = new ctx.THREE.Group();
    const tier = spec?.tier ?? 'minimum';

    if (tier === 'minimum') {
        const grid = new ctx.THREE.GridHelper(8, 8, 0x484848, 0x303030);
        grid.position.y = -0.9;
        group.add(grid);
        if (stageRefs) stageRefs.gridHelper = grid;
        return group;
    }

    const parsedNames = _parseBackdropNames(spec?.backdrop);
    const names = parsedNames.length > 0 ? parsedNames : _autoBackdropForLighting(spec);

    const groundName = names.find(n => !_isSkyOnlyElement(n));
    const hasGroundPlate = Boolean(groundName);
    if (stageRefs) stageRefs.hasGroundPlate = hasGroundPlate;
    if (groundName) {
        _addBasePlate(group, _dioramaColors(groundName), ctx);
    }

    for (const name of names) {
        _renderSceneTheme(group, name, ctx, stageRefs);
    }
    if (tier === 'high') {
        _addAmbientFloatingMotes(group, names, ctx, stageRefs);
    }

    return group;
}
