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
 * Hide the base body's flat shoe block on a leg (a 0.28-tall box at y = -1.26)
 * so species feet (hooves) replace it instead of being glued onto a sneaker.
 * @param {any} leg
 */
function _hideBaseShoe(leg) {
    for (const child of leg?.children ?? []) {
        const p = child?.geometry?.parameters;
        if (p && Math.abs(p.height - 0.28) < 1e-6 && Math.abs(child.position.y + 1.26) < 1e-6) {
            child.visible = false;
        }
    }
}

/**
 * Keratin colour for hooves: an explicit `colors.hoof`, else the shoe colour
 * when it is already dark and muted, else a near-black warm brown.
 * @param {Record<string, any>} c
 * @param {VoxelCtx} ctx
 * @returns {string}
 */
function _hoofColor(c, ctx) {
    if (c.hoof) return c.hoof;
    const shoe = c.shoes ? new ctx.THREE.Color(c.shoes) : null;
    if (shoe) {
        const luma = 0.299 * shoe.r + 0.587 * shoe.g + 0.114 * shoe.b;
        const chroma = Math.max(shoe.r, shoe.g, shoe.b) - Math.min(shoe.r, shoe.g, shoe.b);
        if (luma < 0.12 && chroma < 0.12) return c.shoes;
    }
    return '#2c221d';
}

/**
 * Fur colour for the fetlock tufts: the hair/fur colour, lifted when it is
 * so dark it would vanish against the dark hoof.
 * @param {Record<string, any>} spec
 * @param {VoxelCtx} ctx
 * @returns {string}
 */
function _fetlockFur(spec, ctx) {
    const c = spec?.colors ?? {};
    const fur = spec?.zones?.fur || c.fur || c.hair || ctx.darken(c.skin || '#8a5a2a', 0.1);
    const col = new ctx.THREE.Color(fur);
    const luma = 0.299 * col.r + 0.587 * col.g + 0.114 * col.b;
    return luma < 0.16 ? ctx.lighten(fur, 0.42) : fur;
}

/**
 * Minimalist fetlock fur cuff + clean front V-notch fur chevron on medium/high
 * (keeps the cloven hoof blades completely uncovered).
 * @param {any} leg
 * @param {{ legW: number, legD: number, fur: string, tier: string }} o
 * @param {VoxelCtx} ctx
 */
function _addFetlock(leg, o, ctx) {
    const { legW, legD, fur, tier } = o;
    leg.add(ctx.box(legW + 0.08, 0.14, legD + 0.08, fur, 0, -1.04, 0));
    if (tier === 'minimum') return;
    const shade = ctx.darken(fur, 0.10);
    for (const s of [-1, 1]) {
        const chevron = ctx.box(legW * 0.36, 0.09, 0.08, shade, s * legW * 0.24, -1.11, legD * 0.44);
        leg.add(ctx.rotBox(chevron, [0.24, 0, -s * 0.24]));
    }
}

/**
 * Replace the shoe with an unmistakable cloven hoof: dark recessed heel
 * bridge + two bold angled dark-keratin toe wedges separated by a wide,
 * clearly visible central V-cleft, topped by a clean fetlock fur cuff.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addHooves(limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const tier = spec?.tier ?? 'minimum';
    const { bz, legW } = scale;
    const legD = 0.8 * bz;
    const hoofW = legW * 0.96;
    const keratin = _hoofColor(c, ctx);
    const keratinLight = ctx.lighten(keratin, 0.16);
    const fur = _fetlockFur(spec, ctx);
    const toeD = legD * 0.82 + 0.12;

    for (const leg of [limbs?.legL, limbs?.legR]) {
        if (!leg) continue;
        _hideBaseShoe(leg);
        leg.add(ctx.box(hoofW * 0.84, 0.22, legD * 0.45, '#120d0a', 0, -1.28, -legD * 0.18));
        leg.add(ctx.box(hoofW * 0.14, 0.10, 0.10, '#0c0806', 0, -1.18, 0.14));
        for (const s of [-1, 1]) {
            leg.add(ctx.box(hoofW * 0.42, 0.05, legD * 0.88 + 0.16, keratinLight, s * hoofW * 0.28, -1.375, 0.08));
            const wedge = ctx.box(hoofW * 0.42, 0.22, toeD, keratin, s * hoofW * 0.28, -1.245, 0.075);
            leg.add(ctx.rotBox(wedge, [-0.16, 0, 0]));
            const bevel = ctx.box(hoofW * 0.38, 0.06, 0.15, keratinLight, s * hoofW * 0.28, -1.16, legD * 0.40 + 0.06);
            leg.add(ctx.rotBox(bevel, [-0.16, 0, 0]));
        }
        _addFetlock(leg, { legW, legD, fur, tier }, ctx);
    }
}

/**
 * Pick high-contrast claw color against the paw fur color.
 * @param {string} pawCol
 * @param {string} species
 * @param {VoxelCtx} ctx
 * @returns {string}
 */
function _clawColor(pawCol, species, ctx) {
    if (species === 'lion') return '#f2ead8';
    const col = new ctx.THREE.Color(pawCol || '#8a5a2a');
    const luma = 0.299 * col.r + 0.587 * col.g + 0.114 * col.b;
    return luma < 0.45 ? '#f2ead8' : '#221c20';
}

/**
 * Add unmistakable animal paws & long protruding angled claws replacing the base shoe.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addPaws(limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const species = String(spec?.species ?? c.species ?? '').toLowerCase();
    const { bz, legW } = scale;
    const cuffW = legW * 1.06;
    const cuffD = Math.max(0.8 * bz, legW) + 0.08;
    const legRatio = legW / 0.44;
    const pawCol = c.shoes || c.skin || '#8a5a2a';
    const outerCol = ctx.darken(pawCol, 0.06);
    const clawCol = _clawColor(pawCol, species, ctx);
    const cuffCol = spec?.zones?.belly || ctx.lighten(pawCol, 0.14);

    for (const leg of [limbs?.legL, limbs?.legR]) {
        if (!leg) continue;
        _hideBaseShoe(leg);
        leg.add(ctx.box(legW * 1.04, 0.20, 0.56, pawCol, 0, -1.295, 0.02));
        leg.add(ctx.box(0.14 * legRatio, 0.15, 0.14, pawCol, 0, -1.315, 0.34));
        leg.add(ctx.box(0.13 * legRatio, 0.14, 0.13, outerCol, -0.17 * legRatio, -1.32, 0.31));
        leg.add(ctx.box(0.13 * legRatio, 0.14, 0.13, outerCol,  0.17 * legRatio, -1.32, 0.31));
        leg.add(ctx.rotBox(ctx.box(0.075 * legRatio, 0.10, 0.18, clawCol, 0, -1.31, 0.44), [0.38, 0, 0]));
        leg.add(ctx.rotBox(ctx.box(0.070 * legRatio, 0.095, 0.17, clawCol, -0.17 * legRatio, -1.315, 0.41), [0.38, 0, 0]));
        leg.add(ctx.rotBox(ctx.box(0.070 * legRatio, 0.095, 0.17, clawCol,  0.17 * legRatio, -1.315, 0.41), [0.38, 0, 0]));
        leg.add(ctx.box(cuffW, 0.15, cuffD, cuffCol, 0, -1.07, 0.01));
    }
}

/**
 * Add clawed feline/raccoon/clawed hand paws & wrist fur cuffs when humanoid gloves are skipped.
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
    const clawCol = _clawColor(c.skin || '#8a5a2a', species, ctx);
    const clawZ = 0.04 + armW * 0.38;
    const clawSpread = 0.125 * armRatio;

    for (const [arm, side] of [[limbs?.armL, -1], [limbs?.armR, 1]]) {
        if (!arm) continue;
        arm.add(ctx.box(armW + 0.08, 0.09, armW + 0.08, furCol, 0, -0.84, 0));
        const handX = side * 0.06;
        arm.add(ctx.rotBox(ctx.box(0.07 * armRatio, 0.15, 0.08 * armRatio, clawCol, handX, -1.22, clawZ), [0.28, 0, 0]));
        arm.add(ctx.rotBox(ctx.box(0.065 * armRatio, 0.14, 0.075 * armRatio, clawCol, handX - clawSpread, -1.21, clawZ - 0.015), [0.28, 0, 0]));
        arm.add(ctx.rotBox(ctx.box(0.065 * armRatio, 0.14, 0.075 * armRatio, clawCol, handX + clawSpread, -1.21, clawZ - 0.015), [0.28, 0, 0]));
    }
}

/**
 * Expose bare skin-colored ankles, flat bare feet, and clearly separated big-toe
 * + outer-toe blocks replacing the base shoe.
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {NormalizedScale} scale
 * @param {VoxelCtx} ctx
 */
function _addBarefoot(limbs, spec, scale, ctx) {
    const c = spec?.colors ?? {};
    const { bz, legW } = scale;
    const skinCol = c.skin || '#e0a878';
    const toeCol = ctx.darken(skinCol, 0.06);

    for (const [leg, side] of [[limbs?.legL, -1], [limbs?.legR, 1]]) {
        if (!leg) continue;
        _hideBaseShoe(leg);
        leg.add(ctx.box(legW * 0.86, 0.18, 0.72 * bz, skinCol, 0, -1.19, -0.02));
        leg.add(ctx.box(legW * 0.94, 0.13, 0.62, skinCol, 0, -1.325, 0.06));
        leg.add(ctx.box(legW * 0.30, 0.11, 0.14, toeCol, -side * legW * 0.28, -1.335, 0.40));
        leg.add(ctx.box(legW * 0.44, 0.10, 0.12, toeCol,  side * legW * 0.20, -1.340, 0.39));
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
    if (shoesStyle === 'paws' || shoesStyle.includes('paw') || shoesStyle.includes('claw') || (!shoesStyle && isPawSpecies)) {
        _addPaws(limbs, spec, scale, ctx);
        return;
    }
    if (shoesStyle === 'barefoot' || shoesStyle === 'bare' || shoesStyle.includes('bare')) {
        _addBarefoot(limbs, spec, scale, ctx);
        return;
    }
    if (tier === 'minimum') return;

    if (shoesStyle === 'sneakers' || shoesStyle.includes('sneaker')) {
        _addSneakers(limbs, c, scale, ctx);
    } else if (shoesStyle === 'boots' || shoesStyle.includes('boot')) {
        _addBoots(limbs, c, scale, ctx);
    }
}
