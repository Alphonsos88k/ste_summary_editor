/**
 * @module codex-voxel-outfits
 * Outfit entry point: addOutfitShells() layers the garment shell for the
 * spec's outfit_style, footwear, gloves and tier clothing relief onto the base
 * body.
 */

import { addFootwear } from './codex-voxel-footwear.js';
import { addHighClothingRelief, addMonsterDetails, addRobotVisor, addSculptedGloves, applyTierOutfitLayer } from './codex-voxel-outfit-details.js';
import { normalizeScale } from './codex-voxel-outfit-kit.js';

/** @typedef {import('./codex-voxel-outfit-kit.js').BodyScale} BodyScale */
/** @typedef {import('./codex-voxel-outfit-kit.js').VoxelCtx} VoxelCtx */
/** @typedef {import('./codex-voxel-outfit-kit.js').CharacterLimbs} CharacterLimbs */

/**
 * Add layered 3D outfit shells, footwear details, high-tier collectibles, and template accents.
 * @param {any} group
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {BodyScale} bodyScale
 * @param {VoxelCtx} ctx
 */
export function addOutfitShells(group, limbs, spec, bodyScale, ctx) {
    const scale = normalizeScale(bodyScale);
    const c = spec?.colors ?? {};
    const tier = spec?.tier ?? 'minimum';

    if (tier !== 'minimum') {
        applyTierOutfitLayer(group, limbs, spec, scale, ctx);
    }
    if (tier === 'high') {
        addSculptedGloves(limbs, spec, scale, ctx);
        addHighClothingRelief(group, limbs, spec, scale, ctx);
    }

    addFootwear(limbs, spec, scale, ctx);

    if (spec?.template === 'robot') {
        addRobotVisor(limbs?.headGroup ?? group, c, ctx);
    } else if (spec?.template === 'monster') {
        addMonsterDetails(group, limbs, spec, scale, ctx);
    }
}
