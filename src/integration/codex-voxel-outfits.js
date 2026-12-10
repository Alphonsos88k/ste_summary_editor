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
 * @property {boolean} [hasShell]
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
 * Add a waist belt strictly outside the torso with a 3D framed front buckle
 * and recessed inner block.
 * @param {any} group
 * @param {string} color
 * @param {BodyScale} bodyScale
 * @param {VoxelCtx} ctx
 */
export function addBeltWithBuckle(group, color, bodyScale, ctx) {
    const bx = bodyScale?.bx ?? 1;
    const bz = bodyScale?.bz ?? 0.62;
    const hasShell = Boolean(bodyScale?.hasShell);
    const beltW = hasShell ? bx + 0.2 : bx + 0.12;
    const beltD = hasShell ? bz + 0.22 : bz + 0.12;
    const beltCol = color || '#4a2a10';
    const buckleCol = _pickBuckleColor(beltCol, ctx);
    const recessCol = ctx.darken(beltCol, 0.22);
    const bzFront = hasShell ? bz * 0.5 + 0.13 : bz * 0.5 + 0.07;
    const recessZ = bzFront - 0.002;
    const prongZ = bzFront + 0.015;

    // Waist band strictly outside torso (and outside outfit shells when hasShell is set)
    group.add(ctx.box(beltW, 0.22, beltD, beltCol, 0, 0.88, 0));

    // 4-bar 3D front buckle frame
    ctx.boxes(group, buckleCol, [
        [0.3, 0.055, 0.05, 0, 0.9775, bzFront],
        [0.3, 0.055, 0.05, 0, 0.7825, bzFront],
        [0.055, 0.14, 0.05, -0.1225, 0.88, bzFront],
        [0.055, 0.14, 0.05, 0.1225, 0.88, bzFront],
    ]);

    // Recessed inner leather block + metallic prong stud
    group.add(ctx.box(0.19, 0.14, 0.03, recessCol, 0, 0.88, recessZ));
    group.add(ctx.box(0.06, 0.04, 0.025, buckleCol, -0.04, 0.88, prongZ));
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
 * Add open jacket / coat shells, sleeves, hem flaps, and lapels/shearling trim.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {BodyScale} scale
 * @param {VoxelCtx} ctx
 */
function _addOpenJacket(group, limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const { bx, bz } = scale;
    const coatCol = _coatColor(c, ctx);
    const coatDark = ctx.darken(coatCol, 0.08);
    const coatLight = ctx.lighten(coatCol, 0.08);
    const hasBelly = Boolean(spec?.zones?.belly || c.zones?.belly);
    const shearling = '#f4ede0';
    const frontZ = bz * 0.5 + 0.045;

    // Front panels at ±(bx * 0.29) leaving center shirt/belly strip open
    for (const side of [-1, 1]) {
        group.add(ctx.box(bx * 0.36, 1.12, 0.07, coatCol, side * bx * 0.29, 1.4, frontZ));
        // Side wrap panel (non-coplanar y & x vs front and back panels)
        group.add(ctx.box(0.1, 1.08, bz + 0.05, coatCol, side * (bx * 0.5 + 0.005), 1.41, 0));
        // Lower front & side coat hem flaps flaring outward
        const flap = ctx.box(bx * 0.38, 0.34, 0.07, coatDark, side * bx * 0.3, 0.68, bz * 0.5 + 0.055);
        group.add(ctx.rotBox(flap, [-0.07, 0, side * 0.06]));
        const sideFlap = ctx.box(0.1, 0.32, bz + 0.04, coatDark, side * (bx * 0.5 + 0.005), 0.67, 0);
        group.add(ctx.rotBox(sideFlap, [0, 0, side * 0.06]));
        // Angled lapel wing (V-open toward collar)
        const lapel = ctx.box(0.18, 0.38, 0.06, coatLight, side * bx * 0.16, 1.84, bz * 0.5 + 0.095);
        group.add(ctx.rotBox(lapel, [0.06, -side * 0.12, -side * 0.24]));
    }

    // Back coat panel + rear tail flap + rear collar
    group.add(ctx.box(bx + 0.08, 1.14, 0.07, coatDark, 0, 1.4, -(bz * 0.5 + 0.04)));
    group.add(ctx.rotBox(ctx.box(bx + 0.12, 0.38, 0.07, coatDark, 0, 0.66, -(bz * 0.5 + 0.062)), [0.08, 0, 0]));
    group.add(ctx.box(bx * 0.72, 0.16, 0.08, coatLight, 0, 2.04, -(bz * 0.5 + 0.02)));

    // Jacket sleeves on armL / armR
    const cuffCol = hasBelly ? shearling : coatDark;
    for (const arm of [limbs?.armL, limbs?.armR]) {
        if (!arm) continue;
        arm.add(ctx.box(0.54, 0.76, 0.54, coatCol, 0, -0.3, 0));
        arm.add(ctx.box(0.56, 0.09, 0.56, cuffCol, 0, -0.66, 0));
    }

    // Fluffy cream/ivory shearling collar trim when belly zone is present
    if (hasBelly) {
        _addShearlingCollar(group, bx, bz, shearling, ctx);
    }
}

/**
 * Add fluffy cream/ivory shearling collar trim for open winter coats.
 * @param {any} group
 * @param {number} bx
 * @param {number} bz
 * @param {string} shearling
 * @param {VoxelCtx} ctx
 */
function _addShearlingCollar(group, bx, bz, shearling, ctx) {
    const shade = ctx.darken(shearling, 0.05);
    for (const side of [-1, 1]) {
        const frontTrim = ctx.box(0.2, 0.32, 0.08, shearling, side * bx * 0.17, 1.9, bz * 0.5 + 0.115);
        group.add(ctx.rotBox(frontTrim, [0.05, -side * 0.1, -side * 0.24]));
        group.add(ctx.box(0.22, 0.18, bz * 0.65, shearling, side * bx * 0.36, 2.07, 0.02));
    }
    group.add(ctx.box(bx * 0.78, 0.18, 0.16, shade, 0, 2.09, -(bz * 0.5 - 0.01)));
}

/**
 * Add twin front & back suspender straps with metallic clips above the belt.
 * @param {any} group
 * @param {Record<string, any>} colors
 * @param {BodyScale} scale
 * @param {VoxelCtx} ctx
 */
function _addSuspenders(group, colors, scale, ctx) {
    const { bx, bz } = scale;
    const rawStrap = colors.suspenders || colors.accent || '#6a4020';
    const strapCol = rawStrap === colors.shirt ? ctx.darken(rawStrap, 0.18) : rawStrap;
    const clipCol = '#c8ced8';
    const strapZ = bz * 0.5 + 0.045;
    const clipZ = bz * 0.5 + 0.05;

    for (const side of [-1, 1]) {
        const sx = side * bx * 0.22;
        group.add(ctx.box(0.11, 1.14, 0.05, strapCol, sx, 1.43, strapZ));
        group.add(ctx.box(0.11, 1.14, 0.05, strapCol, sx, 1.43, -strapZ));
        group.add(ctx.box(0.09, 0.16, bz + 0.11, strapCol, sx, 2.04, 0));
        // Metallic clip blocks just above belt (y = 1.0)
        group.add(ctx.box(0.13, 0.11, 0.07, clipCol, sx, 1.0, clipZ));
        group.add(ctx.box(0.13, 0.11, 0.07, clipCol, sx, 1.0, -clipZ));
    }
    group.add(ctx.box(0.26, 0.16, 0.04, ctx.darken(strapCol, 0.1), 0, 1.54, -(bz * 0.5 + 0.047)));
}

/**
 * Add beveled breastplate, emblem core, waist tasset plates, and arm guards.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} colors
 * @param {BodyScale} scale
 * @param {VoxelCtx} ctx
 */
function _addArmorOutfit(group, limbs, colors, scale, ctx) {
    const { bx, bz } = scale;
    const plateCol = colors.armor || colors.accent || '#8c96a4';
    const plateDark = ctx.darken(plateCol, 0.12);
    const plateLight = ctx.lighten(plateCol, 0.1);
    const emblemCol = colors.accent && colors.accent !== plateCol ? colors.accent : '#d8b040';
    const chestZ = bz * 0.5 + 0.04;

    // Breastplate + beveled upper step + backplate + gorget
    group.add(ctx.box(bx + 0.08, 0.84, 0.08, plateCol, 0, 1.54, chestZ));
    group.add(ctx.box(bx * 0.78, 0.44, 0.06, plateLight, 0, 1.66, bz * 0.5 + 0.07));
    group.add(ctx.box(bx + 0.08, 0.84, 0.07, plateDark, 0, 1.54, -(bz * 0.5 + 0.035)));
    group.add(ctx.box(bx * 0.76, 0.13, bz + 0.1, plateLight, 0, 2.02, 0));

    // Diamond emblem frame + core
    const diamond = ctx.box(0.25, 0.25, 0.04, ctx.darken(emblemCol, 0.15), 0, 1.66, bz * 0.5 + 0.105);
    group.add(ctx.rotBox(diamond, [0, 0, Math.PI / 4]));
    group.add(ctx.box(0.14, 0.14, 0.04, emblemCol, 0, 1.66, bz * 0.5 + 0.12));

    // Front, side, and rear waist tasset plates
    for (const side of [-1, 1]) {
        const frontTasset = ctx.box(bx * 0.38, 0.34, 0.06, plateDark, side * bx * 0.27, 0.72, bz * 0.5 + 0.055);
        group.add(ctx.rotBox(frontTasset, [-0.12, 0, side * 0.06]));
        const trimTasset = ctx.box(bx * 0.34, 0.1, 0.05, plateCol, side * bx * 0.28, 0.58, bz * 0.5 + 0.085);
        group.add(ctx.rotBox(trimTasset, [-0.12, 0, side * 0.06]));
        const sideTasset = ctx.box(0.06, 0.36, bz * 0.76, plateDark, side * (bx * 0.5 + 0.05), 0.72, 0);
        group.add(ctx.rotBox(sideTasset, [0, 0, side * 0.1]));
    }
    group.add(ctx.rotBox(ctx.box(bx * 0.88, 0.34, 0.06, plateDark, 0, 0.72, -(bz * 0.5 + 0.055)), [0.12, 0, 0]));

    for (const arm of [limbs?.armL, limbs?.armR]) {
        if (arm) arm.add(ctx.box(0.55, 0.32, 0.55, plateCol, 0, -0.38, 0));
    }
}

/**
 * Add lower tunic skirt/hem band, sleeves, kangaroo pocket, and rolled neck cowl.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} colors
 * @param {BodyScale} scale
 * @param {boolean} isHoodie
 * @param {VoxelCtx} ctx
 */
function _addHoodieOrTunic(group, limbs, colors, scale, isHoodie, ctx) {
    const { bx, bz } = scale;
    const baseCol = colors.shirt || '#35b3cc';
    const shadeDark = ctx.darken(baseCol, 0.1);
    const shadeLight = ctx.lighten(baseCol, 0.1);
    const trimCol = isHoodie ? shadeLight : colors.accent || shadeLight;

    // Lower tunic skirt / hem band + contrasting bottom trim
    group.add(ctx.box(bx + 0.1, 0.36, bz + 0.1, shadeDark, 0, 0.72, 0));
    group.add(ctx.box(bx + 0.12, 0.08, bz + 0.12, trimCol, 0, 0.55, 0));

    // Long sleeves + ribbed cuffs on armL / armR
    for (const arm of [limbs?.armL, limbs?.armR]) {
        if (!arm) continue;
        arm.add(ctx.box(0.54, 0.72, 0.54, baseCol, 0, -0.3, 0));
        arm.add(ctx.box(0.56, 0.09, 0.56, shadeDark, 0, -0.66, 0));
    }

    // Front kangaroo pocket + angled pocket welts
    group.add(ctx.box(bx * 0.58, 0.3, 0.07, shadeLight, 0, 1.04, bz * 0.5 + 0.04));
    for (const side of [-1, 1]) {
        const welt = ctx.box(0.06, 0.24, 0.06, shadeDark, side * bx * 0.3, 1.03, bz * 0.5 + 0.052);
        group.add(ctx.rotBox(welt, [0, 0, side * 0.22]));
        group.add(ctx.box(0.18, 0.18, bz * 0.72, baseCol, side * bx * 0.38, 2.05, 0));
    }

    // Rolled neck cowl + back hood fold
    const cowlY = ctx.Y?.COLLAR ?? _DEFAULT_Y.COLLAR;
    group.add(ctx.rotBox(ctx.box(bx * 0.78, 0.18, 0.16, shadeLight, 0, cowlY, bz * 0.5 - 0.02), [0.12, 0, 0]));
    group.add(ctx.rotBox(ctx.box(bx * 0.84, 0.24, 0.24, shadeDark, 0, cowlY - 0.02, -(bz * 0.5 + 0.06)), [-0.18, 0, 0]));

    if (isHoodie) {
        const cordCol = colors.accent || '#ece8de';
        group.add(ctx.box(0.04, 0.24, 0.03, cordCol, -0.14, 1.84, bz * 0.5 + 0.045));
        group.add(ctx.box(0.04, 0.24, 0.03, cordCol, 0.14, 1.84, bz * 0.5 + 0.045));
    }
}

/**
 * Add sneaker soles, tongue/lace strips, and trouser cuff rings to legs.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} colors
 * @param {BodyScale} scale
 * @param {VoxelCtx} ctx
 */
function _addSneakers(limbs, colors, scale, ctx) {
    const { bx, bz } = scale;
    const soleCol = '#f2f0ea';
    const tongueCol = ctx.lighten(colors.shoes || '#333333', 0.14);
    const cuffCol = ctx.darken(colors.pants || '#2a2a4a', 0.1);

    for (const leg of [limbs?.legL, limbs?.legR]) {
        if (!leg) continue;
        leg.add(ctx.box(0.54 * bx, 0.09, 0.76, soleCol, 0, -1.355, 0.05));
        leg.add(ctx.box(0.5 * bx, 0.11, 0.13, soleCol, 0, -1.32, 0.36));
        leg.add(ctx.rotBox(ctx.box(0.24 * bx, 0.16, 0.08, tongueCol, 0, -1.14, 0.24), [-0.25, 0, 0]));
        leg.add(ctx.box(0.26 * bx, 0.04, 0.06, soleCol, 0, -1.17, 0.278));
        leg.add(ctx.box(0.26 * bx, 0.04, 0.06, soleCol, 0, -1.23, 0.326));
        leg.add(ctx.box(0.48 * bx, 0.12, 0.8 * bz + 0.07, cuffCol, 0, -1.06, 0));
    }
}

/**
 * Add cloven hoof toe/notch geometry and furry fetlock cuffs to legs.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {BodyScale} scale
 * @param {VoxelCtx} ctx
 */
function _addHooves(limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const { bx, bz } = scale;
    const hoofCol = c.shoes || '#1a0a04';
    const toeCol = ctx.darken(hoofCol, 0.05);
    const fetlockCol = spec?.zones?.belly || ctx.lighten(c.skin || c.hair || '#8a5a2a', 0.08);

    for (const leg of [limbs?.legL, limbs?.legR]) {
        if (!leg) continue;
        leg.add(ctx.box(0.21 * bx, 0.22, 0.12, toeCol, -0.13 * bx, -1.285, 0.37));
        leg.add(ctx.box(0.21 * bx, 0.22, 0.12, toeCol, 0.13 * bx, -1.285, 0.37));
        leg.add(ctx.box(0.08 * bx, 0.23, 0.06, '#090503', 0, -1.278, 0.39));
        leg.add(ctx.box(0.22 * bx, 0.12, 0.08, hoofCol, 0, -1.2, -0.31));
        leg.add(ctx.box(0.5 * bx, 0.18, 0.8 * bz + 0.1, fetlockCol, 0, -1.08, 0.01));
    }
}

/**
 * Add tiered animal toe pads, claws, and padded paw cuffs to legs.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {BodyScale} scale
 * @param {VoxelCtx} ctx
 */
function _addPaws(limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const { bx, bz } = scale;
    const pawCol = c.shoes || c.skin || '#8a5a2a';
    const outerCol = ctx.darken(pawCol, 0.05);
    const clawCol = ctx.darken(pawCol, 0.18);
    const cuffCol = spec?.zones?.belly || ctx.lighten(pawCol, 0.16);

    for (const leg of [limbs?.legL, limbs?.legR]) {
        if (!leg) continue;
        leg.add(ctx.box(0.13 * bx, 0.16, 0.12, pawCol, 0, -1.316, 0.405));
        leg.add(ctx.box(0.12 * bx, 0.14, 0.1, outerCol, -0.16 * bx, -1.324, 0.39));
        leg.add(ctx.box(0.12 * bx, 0.14, 0.1, outerCol, 0.16 * bx, -1.324, 0.39));
        leg.add(ctx.box(0.06 * bx, 0.06, 0.04, clawCol, 0, -1.355, 0.465));
        leg.add(ctx.box(0.055 * bx, 0.055, 0.04, clawCol, -0.16 * bx, -1.355, 0.445));
        leg.add(ctx.box(0.055 * bx, 0.055, 0.04, clawCol, 0.16 * bx, -1.355, 0.445));
        leg.add(ctx.box(0.5 * bx, 0.18, 0.8 * bz + 0.1, cuffCol, 0, -1.08, 0.01));
    }
}

/**
 * Add folded boot cuffs and heavy soles to legs.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} colors
 * @param {BodyScale} scale
 * @param {VoxelCtx} ctx
 */
function _addBoots(limbs, colors, scale, ctx) {
    const { bx, bz } = scale;
    const bootCol = colors.shoes || '#4a2c14';
    const cuffCol = ctx.lighten(bootCol, 0.1);
    const soleCol = ctx.darken(bootCol, 0.15);
    const legSpecs = [
        { leg: limbs?.legL, side: -1 },
        { leg: limbs?.legR, side: 1 },
    ];

    for (const { leg, side } of legSpecs) {
        if (!leg) continue;
        leg.add(ctx.box(0.5 * bx, 0.24, 0.8 * bz + 0.07, bootCol, 0, -1.02, 0.01));
        leg.add(ctx.box(0.54 * bx, 0.18, 0.8 * bz + 0.12, cuffCol, 0, -1.08, 0.02));
        leg.add(ctx.box(0.05, 0.07, 0.1, '#d8b040', side * 0.275 * bx, -1.08, 0.02));
        leg.add(ctx.box(0.53 * bx, 0.08, 0.75, soleCol, 0, -1.36, 0.05));
    }
}

/**
 * Dispatch footwear shell creation based on tier and shoes_style.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {BodyScale} scale
 * @param {VoxelCtx} ctx
 */
function _addFootwear(limbs, spec, scale, ctx) {
    const tier = spec?.tier ?? 'minimum';
    const c = spec?.colors ?? {};
    const shoesStyle = (c.shoes_style ?? spec?.shoes_style ?? '').toLowerCase();

    if (shoesStyle === 'hooves' || shoesStyle.includes('hoof')) {
        _addHooves(limbs, spec, scale, ctx);
        return;
    }
    if (shoesStyle === 'paws' || shoesStyle.includes('paw')) {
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
 * Add monster brow ridge, jagged shoulder horns, and clawed hand tips.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} colors
 * @param {VoxelCtx} ctx
 */
function _addMonsterDetails(group, limbs, colors, ctx) {
    const headTarget = limbs?.headGroup ?? group;
    const browCol = ctx.darken(colors.skin || '#5a7a4a', 0.14);
    const hornCol = colors.accent || '#d8ccb8';
    const clawCol = ctx.darken(hornCol, 0.12);

    if ((colors?.hair_style ?? '').toLowerCase() !== 'hooded') {
        for (const side of [-1, 1]) {
            const brow = ctx.box(0.32, 0.055, 0.06, browCol, side * 0.21, 2.864, 0.502);
            headTarget.add(ctx.rotBox(brow, [0.04, 0, side * 0.10]));
        }
    }

    const armSpecs = [
        { arm: limbs?.armL, side: -1 },
        { arm: limbs?.armR, side: 1 },
    ];
    for (const { arm, side } of armSpecs) {
        if (!arm) continue;
        const mainHorn = ctx.box(0.14, 0.28, 0.14, hornCol, side * 0.22, 0.12, 0);
        arm.add(ctx.rotBox(mainHorn, [0, 0, -side * 0.42]));
        const backSpike = ctx.box(0.1, 0.18, 0.1, clawCol, side * 0.2, 0.02, -0.14);
        arm.add(ctx.rotBox(backSpike, [-0.25, 0, -side * 0.55]));

        const handX = side * 0.06;
        arm.add(ctx.rotBox(ctx.box(0.07, 0.14, 0.07, clawCol, handX, -1.23, 0.16), [0.18, 0, 0]));
        arm.add(ctx.rotBox(ctx.box(0.06, 0.12, 0.06, clawCol, handX - 0.13, -1.22, 0.14), [0.18, 0, 0]));
        arm.add(ctx.rotBox(ctx.box(0.06, 0.12, 0.06, clawCol, handX + 0.13, -1.22, 0.14), [0.18, 0, 0]));
    }
}

/**
 * Add layered 3D outfit shells, footwear details, and emissive/creature template accents.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {BodyScale} bodyScale
 * @param {VoxelCtx} ctx
 */
export function addOutfitShells(group, limbs, spec, bodyScale, ctx) {
    const scale = { bx: bodyScale?.bx ?? 1, bz: bodyScale?.bz ?? 0.62 };
    const c = spec?.colors ?? {};
    const tier = spec?.tier ?? 'minimum';
    const outfit = (c.outfit_style ?? spec?.outfit_style ?? '').toLowerCase();

    if (tier !== 'minimum') {
        if (outfit === 'open_jacket' || outfit === 'coat' || outfit.includes('coat') || outfit.includes('jacket')) {
            _addOpenJacket(group, limbs, spec, scale, ctx);
        } else if (outfit === 'suspenders' || outfit.includes('suspender')) {
            _addSuspenders(group, c, scale, ctx);
        } else if (outfit === 'armor' || outfit === 'knight' || outfit.includes('armor') || outfit.includes('knight')) {
            _addArmorOutfit(group, limbs, c, scale, ctx);
        } else if (outfit === 'hoodie' || outfit === 'tunic' || outfit.includes('hoodie') || outfit.includes('tunic')) {
            _addHoodieOrTunic(group, limbs, c, scale, outfit.includes('hoodie'), ctx);
        }
    }

    _addFootwear(limbs, spec, scale, ctx);

    if (spec?.template === 'robot') {
        _addRobotVisor(limbs?.headGroup ?? group, c, ctx);
    } else if (spec?.template === 'monster') {
        _addMonsterDetails(group, limbs, c, ctx);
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
    // Chamfered darker earth/stone base rim underneath
    group.add(ctx.box(5.7, 0.22, 5.1, palette.rim, 0, -1.252, 0));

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

/**
 * Build either a ground grid (minimum/empty) or a bevel-edged 3D diorama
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
    const names = _parseBackdropNames(spec?.backdrop);

    if (tier === 'minimum' || names.length === 0) {
        const grid = new ctx.THREE.GridHelper(8, 8, 0x484848, 0x303030);
        grid.position.y = -0.9;
        group.add(grid);
        if (stageRefs) stageRefs.gridHelper = grid;
        return group;
    }

    const groundName = names.find(n => !_isSkyOnlyElement(n));
    const hasGroundPlate = Boolean(groundName);
    if (stageRefs) stageRefs.hasGroundPlate = hasGroundPlate;
    if (groundName) {
        _addBasePlate(group, _dioramaColors(groundName), ctx);
    }

    for (const name of names) {
        _renderSceneTheme(group, name, ctx, stageRefs);
    }

    return group;
}
