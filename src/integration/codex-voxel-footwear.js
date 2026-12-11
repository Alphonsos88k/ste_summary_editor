/**
 * @module codex-voxel-footwear
 * Feet and hands by shoes_style: sneakers, boots, hooves, foot paws and hand
 * paws.
 */

/** @typedef {import('./codex-voxel-outfit-kit.js').NormalizedScale} NormalizedScale */
/** @typedef {import('./codex-voxel-outfit-kit.js').VoxelCtx} VoxelCtx */
/** @typedef {import('./codex-voxel-outfit-kit.js').CharacterLimbs} CharacterLimbs */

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
export function addHandPaws(limbs, spec, scale, ctx) {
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
export function addFootwear(limbs, spec, scale, ctx) {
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
