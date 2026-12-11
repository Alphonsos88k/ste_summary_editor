/**
 * @module codex-voxel-garments
 * Garment shells by family: open jacket / coat (+ shearling collar),
 * suspenders, plate armour (+ pauldrons), hoodie / tunic and stylized tunic
 * details.
 */

import { hasBeltAccessory } from './codex-voxel-belt.js';
import { DEFAULT_Y, accTypeLower } from './codex-voxel-outfit-kit.js';

/** @typedef {import('./codex-voxel-outfit-kit.js').NormalizedScale} NormalizedScale */
/** @typedef {import('./codex-voxel-outfit-kit.js').VoxelCtx} VoxelCtx */
/** @typedef {import('./codex-voxel-outfit-kit.js').CharacterLimbs} CharacterLimbs */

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
export function hasShoulderPadAccessory(spec) {
    const accs = Array.isArray(spec?.accessories) ? spec.accessories : [];
    return accs.some(a => accTypeLower(a) === 'shoulder_pad');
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
export function addOpenJacket(group, limbs, spec, scale, ctx) {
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
export function addSuspenders(group, colors, scale, ctx) {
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
export function addArmorOutfit(group, limbs, spec, scale, ctx) {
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

    if (!hasShoulderPadAccessory(spec)) {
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
export function addHoodieOrTunic(group, limbs, spec, scale, isHoodie, ctx) {
    const tier = spec?.tier ?? 'high';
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

    // Lower tunic skirt / hem band + contrasting bottom trim. No waist strip:
    // a band at belt height reads as a belt, and belts are opt-in accessories.
    const skirtCol = isHoodie ? ctx.darken(baseCol, 0.04) : shadeDark;
    group.add(ctx.box(waistBx + 0.1, 0.36, bz + bellyDepth + 0.1, skirtCol, 0, 0.72, bellyDepth * 0.5));
    group.add(ctx.box(waistBx + 0.12, 0.08, bz + bellyDepth + 0.12, trimCol, 0, 0.55, bellyDepth * 0.5));

    // Long sleeves + ribbed cuffs on armL / armR scaled to armW
    _addArmSleevesAndCuffs(limbs, baseCol, shadeDark, 0.72, armW, ctx);

    // Front kangaroo pocket; angled welt fold strips on high tier only
    group.add(ctx.box(waistBx * 0.58, 0.3, 0.07, shadeLight, 0, 1.04, bellyFrontZ + 0.04));
    for (const side of [-1, 1]) {
        if (tier === 'high') {
            const welt = ctx.box(0.06, 0.24, 0.06, shadeDark, side * waistBx * 0.3, 1.03, bellyFrontZ + 0.052);
            group.add(ctx.rotBox(welt, [0, 0, side * 0.22]));
        }
        group.add(ctx.box(0.18, 0.18, bz * 0.72, baseCol, side * shoulderBx * 0.38, 2.05, 0));
    }

    // Rolled neck cowl + back hood fold anchored to chestFrontZ
    const cowlY = ctx.Y?.COLLAR ?? DEFAULT_Y.COLLAR;
    group.add(ctx.rotBox(ctx.box(shoulderBx * 0.78, 0.18, 0.16, shadeLight, 0, cowlY, chestFrontZ - 0.02), [0.12, 0, 0]));
    group.add(ctx.rotBox(ctx.box(shoulderBx * 0.84, 0.24, 0.24, shadeDark, 0, cowlY - 0.02, -(bz * 0.5 + 0.06)), [-0.18, 0, 0]));

    if (isHoodie) {
        if (tier === 'high') {
            const cordCol = colors.accent || '#ece8de';
            const cordX = Math.max(0.11, shoulderBx * 0.14);
            for (const side of [-1, 1]) {
                group.add(ctx.box(0.04, 0.24, 0.03, cordCol, side * cordX, 1.84, chestFrontZ + 0.045));
                group.add(ctx.box(0.048, 0.05, 0.038, shadeDark, side * cordX, 1.71, chestFrontZ + 0.046));
            }
        }
    } else {
        group.add(ctx.box(0.14, 0.22, 0.04, trimCol, 0, 1.9, chestFrontZ + 0.032));
    }
}

/**
 * Add stylized 3D tunic layering when outfit_style is empty on medium/high tiers:
 * clean collar placket & rolled cuffs at medium; waist shirt fold & angled collar tabs at high.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
export function addStylizedTunicDetails(group, limbs, spec, scale, ctx) {
    const tier = spec?.tier ?? 'high';
    const c = spec?.colors ?? {};
    const { bx, bz, shoulderScale, armW, legW, bellyDepth, waistScale } = scale;
    const shoulderBx = bx * shoulderScale;
    const waistBx = bx * waistScale;
    const chestFrontZ = bz * 0.5;
    const shirtCol = c.shirt || '#35b3cc';
    const pantsCol = c.pants || '#6a4a9a';
    const shirtDark = ctx.darken(shirtCol, 0.1);
    const shirtLight = ctx.lighten(shirtCol, 0.14);

    if (tier === 'high') {
        const foldD = bz + bellyDepth * 0.65 + 0.09;
        const foldZ = bellyDepth * 0.25;
        group.add(ctx.box(waistBx + 0.09, 0.15, foldD, shirtDark, 0, 0.77, foldZ));
        group.add(ctx.box(waistBx + 0.05, 0.07, bz + bellyDepth * 0.65 + 0.05, shirtLight, 0, 0.68, foldZ));
    }

    // Tailored collar ring + front V-collar placket; angled collar fold tabs on high tier
    group.add(ctx.box(shoulderBx * 0.62, 0.07, bz + 0.045, shirtLight, 0, 2.03, 0));
    group.add(ctx.box(0.12, 0.24, 0.04, shirtLight, 0, 1.88, chestFrontZ + 0.038));
    if (tier === 'high') {
        for (const side of [-1, 1]) {
            const tab = ctx.box(0.16, 0.11, 0.045, shirtLight, side * shoulderBx * 0.16, 1.96, chestFrontZ + 0.032);
            group.add(ctx.rotBox(tab, [0.06, 0, -side * 0.22]));
        }
        if (!hasBeltAccessory(spec) && waistScale >= 0.9) {
            group.add(ctx.box(0.15, 0.17, 0.035, shirtDark, shoulderBx * 0.25, 1.66, chestFrontZ + 0.024));
        }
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
    const species = String(spec?.species ?? c.species ?? '').toLowerCase();
    const shoesStyle = (c.shoes_style ?? spec?.shoes_style ?? '').toLowerCase();
    const hasFootwearCuff = /sneaker|boot|hoof|hooves|paw|claw/.test(shoesStyle) || (!shoesStyle && (species === 'lion' || species === 'raccoon'));
    const legCuffW = legW * 1.08;
    const legCuffD = Math.max(0.8 * bz, legW) + 0.07;
    const legCuffY = hasFootwearCuff ? -0.88 : -1.06;
    const pantCuffCol = ctx.darken(pantsCol, 0.12);
    for (const leg of [limbs?.legL, limbs?.legR]) {
        if (leg) leg.add(ctx.box(legCuffW, 0.11, legCuffD, pantCuffCol, 0, legCuffY, 0));
    }
}
