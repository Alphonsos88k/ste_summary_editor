/**
 * @module codex-voxel-character
 * buildCharacter(): assembles one character group from a spec — resolves
 * species traits and body scale, then adds body, hair, anthro features, face,
 * facial hair, outfit shells, accessories, tattoos and chibi head scale.
 */

import { applyTierAccessories, applyTierTattoosAndCustom } from './codex-voxel-accessories.js';
import { addAnthroFeatures } from './codex-voxel-anthro.js';
import { defaultEarStyle } from './codex-voxel-appendages.js';
import { createDefaultSpec } from './codex-voxel-archetypes.js';
import { addBellyZone } from './codex-voxel-belly.js';
import { buildScale } from './codex-voxel-body-scale.js';
import { addBaseBody, addTierSleevesAndCollar } from './codex-voxel-body.js';
import { resolveExpression } from './codex-voxel-expressions.js';
import { addFace } from './codex-voxel-face.js';
import { addVoxelFacialHair } from './codex-voxel-facial-hair.js';
import { addVoxelHair } from './codex-voxel-hair.js';
import { makeVoxelCtx } from './codex-voxel-materials.js';
import { addOutfitShells } from './codex-voxel-outfits.js';
import { BODY_Y, THREE, rig } from './codex-voxel-runtime.js';

function _resolveFlag(primary, secondary, fallback) {
    if (primary !== undefined) return Boolean(primary);
    if (secondary !== undefined) return Boolean(secondary);
    return fallback;
}

function _resolveCharTraits(active, template) {
    const species  = String(active.species ?? active.colors?.species ?? '').toLowerCase().trim();
    const zones    = active.zones ?? active.colors?.zones ?? {};
    const cols     = active.colors ?? {};
    const hasMane  = _resolveFlag(active.mane, cols.mane, species === 'lion');
    const hasTusks = _resolveFlag(active.tusks, cols.tusks, species === 'orc');
    const hasBandit = _resolveFlag(active.bandit_mask, cols.bandit_mask, species === 'raccoon');
    const hasMuzzle = _resolveFlag(active.muzzle, cols.muzzle, template === 'anthro_biped');
    const earStyle = String(active.ears ?? cols.ears ?? defaultEarStyle(species, template)).toLowerCase().trim();
    return {
        species, zones, hasMane, hasTusks, hasBandit, hasMuzzle, earStyle,
        c: {
            ...createDefaultSpec().colors, ...cols, zones, species,
            mane: hasMane, tusks: hasTusks, bandit_mask: hasBandit, muzzle: hasMuzzle, ears: earStyle,
        },
    };
}

export function buildCharacter(spec) {
    const g          = new THREE.Group();
    const active     = spec ?? createDefaultSpec();
    const tier       = active.tier ?? 'minimum';
    const template   = active.template ?? 'humanoid';
    const traits     = _resolveCharTraits(active, template);
    const { species, zones, hasMane, hasTusks, hasMuzzle, earStyle, c } = traits;
    const outfitSty  = (c.outfit_style ?? active.outfit_style ?? '').toLowerCase();
    const hasShell   = tier !== 'minimum' && /open_jacket|coat|jacket|armor|knight|hoodie|tunic/.test(outfitSty);
    const shoulderW  = active.shoulder_width ?? c.shoulder_width;
    const scaleOver  = { belly: active.belly ?? c.belly, height_scale: active.height_scale ?? c.height_scale, height: active.height ?? c.height };
    const bodyScale  = { ...buildScale(active.build, shoulderW, scaleOver), hasShell };
    const charBaseY  = -0.90 + 0.60 * bodyScale.heightScale;
    const expression = resolveExpression(active, c, template);
    const seedKey    = String(active.seed ?? active.name ?? `${c.skin}|${c.hair}|${c.shirt}|${bodyScale.buildKey}|${expression}`);

    rig.bodyScale = bodyScale;
    rig.heightScale = bodyScale.heightScale;
    rig.charBaseY = charBaseY;
    const ctx  = makeVoxelCtx();
    rig.limbs = { armL: null, armR: null, legL: null, legR: null, wingL: null, wingR: null, headGroup: null };
    addBaseBody(g, c, bodyScale, { template, tier, expression, outfitSty });

    const headGroup = rig.limbs.headGroup;
    const hairWrap = new THREE.Group();
    if (bodyScale.headW !== 1 || bodyScale.headH !== 1) {
        hairWrap.scale.set(bodyScale.headW, bodyScale.headH, 1);
        hairWrap.position.y = BODY_Y.HEAD * (1 - bodyScale.headH);
    }
    headGroup.add(hairWrap);

    const hairStyle = (c.hair_style ?? 'short').toLowerCase();
    if (!(hasMane && hairStyle !== 'hooded')) {
        addVoxelHair(hairWrap, c, ctx, tier, seedKey);
    }
    if (hasMuzzle || hasMane || ['lion', 'raccoon', 'cat', 'anthro'].includes(earStyle)) {
        addAnthroFeatures(headGroup, c, { bodyGroup: g, bodyScale, tier, species, hasMuzzle, hasMane, earStyle });
    }
    if (template === 'anthro_biped' || c.zones?.belly) addBellyZone(g, c, bodyScale);
    addFace(headGroup, c, template, { tier, expression, bodyScale, species, earStyle, hasMuzzle, hasTusks });
    if ((c.facial_hair ?? '').toLowerCase() !== 'stubble') {
        addVoxelFacialHair(hairWrap, c, template, ctx, tier, seedKey);
    }

    if (tier !== 'minimum') addTierSleevesAndCollar(g, c, outfitSty, bodyScale);
    addOutfitShells(g, rig.limbs, { ...active, colors: c, zones }, bodyScale, ctx);

    applyTierAccessories(g, headGroup, active, c, tier);
    applyTierTattoosAndCustom(g, active, bodyScale, tier);
    _applyHeadProportion(headGroup, active.proportion);

    g.scale.set(1, bodyScale.heightScale, 1);
    g.position.y = charBaseY;
    return g;
}

function _applyHeadProportion(headGroup, proportion) {
    if (proportion !== 'chibi' || !headGroup) return;
    const s = 1.24;
    headGroup.scale.setScalar(s);
    headGroup.position.y = BODY_Y.COLLAR * (1 - s);
}
