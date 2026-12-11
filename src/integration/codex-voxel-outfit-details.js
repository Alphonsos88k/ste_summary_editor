/**
 * @module codex-voxel-outfit-details
 * Tier outfit detail layer: sculpted gloves, leg relief, high-tier clothing
 * relief, robot visor and monster details.
 */

import { addBeltHipPouch, hasBeltAccessory, resolveBeltColor } from './codex-voxel-belt.js';
import { addHandPaws } from './codex-voxel-footwear.js';
import { addArmorOutfit, addHoodieOrTunic, addOpenJacket, addStylizedTunicDetails, addSuspenders, hasShoulderPadAccessory } from './codex-voxel-garments.js';
import { DEFAULT_Y } from './codex-voxel-outfit-kit.js';

/** @typedef {import('./codex-voxel-outfit-kit.js').NormalizedScale} NormalizedScale */
/** @typedef {import('./codex-voxel-outfit-kit.js').VoxelCtx} VoxelCtx */
/** @typedef {import('./codex-voxel-outfit-kit.js').CharacterLimbs} CharacterLimbs */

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
 * Hide the bare base hand mesh on an arm so sculpted high-tier gloves cover
 * it completely across all builds without skin peeking beneath the cuff/palm.
 * @param {any} arm
 */
function _hideBaseHand(arm) {
    for (const child of arm?.children ?? []) {
        const p = child?.geometry?.parameters;
        if (p && Math.abs(p.height - 0.31) < 1e-6 && Math.abs(child.position.y + 1.05) < 1e-6) {
            child.visible = false;
        }
    }
}

/**
 * Add high-tier 3D sculpted cuffed gloves (or clawed paws for pawed species/monsters).
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
export function addSculptedGloves(limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const outfit = (c.outfit_style ?? spec?.outfit_style ?? '').toLowerCase();
    const shoesStyle = (c.shoes_style ?? spec?.shoes_style ?? '').toLowerCase();
    const species = String(spec?.species ?? c.species ?? '').toLowerCase();
    const hasPaws = shoesStyle === 'paws' || shoesStyle.includes('paw') || shoesStyle.includes('claw');
    const isPawSpecies = species === 'lion' || species === 'raccoon';

    if (spec?.template === 'monster') return;
    if (hasPaws || (!shoesStyle && isPawSpecies)) {
        addHandPaws(limbs, spec, scale, ctx);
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
        _hideBaseHand(arm);
        // Two-step cuffed wrist ridge sitting above the hand
        arm.add(ctx.box(armW + 0.09, 0.105, armW + 0.09, gloveCol, 0, -0.855, 0));
        arm.add(ctx.box(armW + 0.115, 0.055, armW + 0.115, cuffRimCol, 0, -0.798, 0));

        const handGroup = new ctx.THREE.Group();
        handGroup.position.set(side * 0.06, -1.05, 0.03);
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
export function addHighClothingRelief(group, limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const { bx, bz, shoulderScale, armW, hasShell } = scale;
    const shoulderBx = bx * shoulderScale;
    const chestFrontZ = bz * 0.5;
    const outfit = (c.outfit_style ?? spec?.outfit_style ?? '').toLowerCase();
    const isArmor = outfit.includes('armor') || outfit.includes('knight');
    const isJacket = outfit.includes('jacket') || outfit.includes('coat');

    _addLegRelief(limbs, c, scale, isArmor, ctx);

    if (hasBeltAccessory(spec)) {
        addBeltHipPouch(group, resolveBeltColor(spec), scale, ctx);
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
export function addRobotVisor(target, colors, ctx) {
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
export function addMonsterDetails(group, limbs, spec, scale, ctx) {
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
    const hasShoulderPad = hasShoulderPadAccessory(spec);
    const headY = ctx.Y?.HEAD ?? DEFAULT_Y.HEAD;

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
export function applyTierOutfitLayer(group, limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const outfit = (c.outfit_style ?? spec?.outfit_style ?? '').toLowerCase();

    if (outfit === 'open_jacket' || outfit === 'coat' || outfit.includes('coat') || outfit.includes('jacket')) {
        addOpenJacket(group, limbs, spec, scale, ctx);
    } else if (outfit === 'suspenders' || outfit.includes('suspender')) {
        addSuspenders(group, c, scale, ctx);
    } else if (outfit === 'armor' || outfit === 'knight' || outfit.includes('armor') || outfit.includes('knight')) {
        addArmorOutfit(group, limbs, spec, scale, ctx);
    } else if (outfit === 'hoodie' || outfit === 'tunic' || outfit.includes('hoodie') || outfit.includes('tunic')) {
        addHoodieOrTunic(group, limbs, spec, scale, outfit.includes('hoodie'), ctx);
    } else {
        addStylizedTunicDetails(group, limbs, spec, scale, ctx);
    }
}
