/**
 * @module codex-voxel-hair
 * Stylized 3D voxel hair entry point: addVoxelHair() picks the style builder
 * (see the codex-voxel-hair-* modules) and adds high-tier micro relief.
 * Facial hair lives in codex-voxel-facial-hair.js.
 */

import { addCrownForStyle } from './codex-voxel-hair-crowns.js';
import { addHoodedHair } from './codex-voxel-hair-hood.js';
import { createPalette, createPlaneTracker, normalizeStyle, normalizeTier } from './codex-voxel-hair-kit.js';
import { addBraidsHair, addBunHair, addCurlyHair, addLongHair, addPonytailHair } from './codex-voxel-hair-long.js';
import { addHighMicroVoxelRelief } from './codex-voxel-hair-relief.js';
import { addFadeHair, addMohawkHair } from './codex-voxel-hair-shaved.js';
import { addBangsHair, addMessyHair, addShortHair, addSpikyHair } from './codex-voxel-hair-short.js';

/** @typedef {import('./codex-voxel-hair-kit.js').VoxelGroup} VoxelGroup */
/** @typedef {import('./codex-voxel-hair-kit.js').VoxelHairColors} VoxelHairColors */
/** @typedef {import('./codex-voxel-hair-kit.js').VoxelHairContext} VoxelHairContext */
/** @typedef {import('./codex-voxel-hair-kit.js').HairBuildOpts} HairBuildOpts */

/** @type {Record<string, (g:VoxelGroup, o:HairBuildOpts) => void>} */
const _HAIR_BUILDERS = {
    short:    (g, o) => addShortHair(g, o),
    messy:    (g, o) => addMessyHair(g, o),
    bangs:    (g, o) => addBangsHair(g, o),
    curly:    (g, o) => addCurlyHair(g, o, false),
    wavy:     (g, o) => addCurlyHair(g, o, true),
    long:     (g, o) => addLongHair(g, o, false),
    flowing:  (g, o) => addLongHair(g, o, true),
    spiky:    (g, o) => addSpikyHair(g, o),
    ponytail: (g, o) => addPonytailHair(g, o),
    bun:      (g, o) => addBunHair(g, o),
    braids:   (g, o) => addBraidsHair(g, o),
};

/** Styles that build their own scalp (no shared crown dome / relief pass). */
/** @type {Record<string, (g:VoxelGroup, o:HairBuildOpts) => void>} */
const _SHAVED_BUILDERS = {
    mohawk: (g, o) => addMohawkHair(g, o),
    fade:   (g, o) => addFadeHair(g, o),
};

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Add sculpted 3D voxel hair to `group` using 3-tone directional shading.
 * @param {VoxelGroup} group
 * @param {VoxelHairColors|undefined} colors
 * @param {VoxelHairContext} ctx
 * @param {'minimum'|'medium'|'high'|string} [tier='high']
 * @param {string} [seed='']
 */
export function addVoxelHair(group, colors, ctx, tier = 'high', seed = '') {
    const style = normalizeStyle(colors?.hair_style);
    if (style === 'bald') return;

    const normTier = normalizeTier(tier);
    const palette = createPalette(colors, ctx);
    const rnd = ctx.seededRnd(`${palette.base}|${style}|${normTier}|${seed}`);
    const dy = (ctx?.Y?.HEAD ?? 2.65) - 2.65;
    /** @type {HairBuildOpts} */
    const opts = { palette, rnd, ctx, dy, tier: normTier, planes: createPlaneTracker(), skin: colors?.skin };
    // Tag the wrap so head-top accessories (witch hat) can find and trim the hair
    if (group && typeof group === 'object') {
        group.userData = { ...(group.userData ?? {}), codexHair: true, hairStyle: style };
    }

    if (style === 'hooded') {
        addHoodedHair(group, opts, colors);
        return;
    }
    const shavedBuilder = _SHAVED_BUILDERS[style];
    if (shavedBuilder) {
        shavedBuilder(group, opts);
        return;
    }

    addCrownForStyle(group, opts, style);

    const buildStyle = _HAIR_BUILDERS[style] ?? _HAIR_BUILDERS.short;
    buildStyle(group, opts);

    if (normTier === 'high') {
        addHighMicroVoxelRelief(group, opts, style);
    }
}
