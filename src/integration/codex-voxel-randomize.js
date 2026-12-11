/**
 * @module codex-voxel-randomize
 * randomizeSpec(): seeded random character from the archetype roster —
 * non-repeating archetype pick, build/shoulder/height/belly/hair axes, species
 * skin palettes, accent/eye/hair colour palettes and belt chance.
 */

import { SHOWCASE_ARCHETYPES, cloneSpec } from './codex-voxel-archetypes.js';
import { darken, lighten, mixColor } from './codex-voxel-color.js';
import { EXPRESSIONS } from './codex-voxel-expressions.js';
import { accessoryType, seededRnd } from './codex-voxel-spec-utils.js';

export const RAND_POSES = ['hero', 'action', 'floating', 'relaxed'];
const _RAND_BUILDS = ['skinny', 'slim', 'medium', 'muscular', 'stocky', 'fat'];
const _RAND_SHOULDERS = ['narrow', 'normal', 'wide', 'heroic'];
const _RAND_HEIGHTS = [0.86, 0.92, 1.0, 1.0, 1.08, 1.15];
const _RAND_HAIR_STYLES = ['messy', 'fade', 'bangs', 'long', 'short', 'spiky', 'curly', 'mohawk', 'ponytail', 'braids', 'hooded'];
const _RAND_LIGHTING = ['standard', 'warm', 'cool', 'dramatic', 'eerie'];
export const RAND_ACCENTS = ['#d8a438', '#e84855', '#3bc4a8', '#5299e8', '#e88a28', '#a064e8', '#48b860'];
const _RAND_HUMAN_SKINS = ['#f5c69c', '#eab580', '#d09058', '#a46438', '#683c20'];
const _RAND_EYES = ['#3ca858', '#38b6ff', '#e8a028', '#a858e8', '#e84855', '#40d0c0'];
const _RAND_HAIR_COLS = ['#241c18', '#5a361c', '#8c4e24', '#d89a38', '#c84228', '#eae6dc', '#4a5898'];

let _randCounter   = 0;
let _lastRandomIdx = -1;

function _pickNonRepeatingArchetype(rnd) {
    let idx = Math.floor(rnd() * SHOWCASE_ARCHETYPES.length);
    if (idx === _lastRandomIdx) {
        const step = 1 + Math.floor(rnd() * (SHOWCASE_ARCHETYPES.length - 1));
        idx = (idx + step) % SHOWCASE_ARCHETYPES.length;
    }
    _lastRandomIdx = idx;
    return idx;
}

function _randomizeBelt(out, rnd) {
    const outfit = String(out.colors?.outfit_style ?? '').toLowerCase();
    const isHoodie = outfit === 'hoodie';
    const isAdventurer = /armor|knight|open_jacket|coat|suspenders/.test(outfit);
    const beltChance = isAdventurer ? 0.75 : 0.4;
    const keepBelt = !isHoodie && rnd() < beltChance;
    const hasBelt = out.accessories.some(a => accessoryType(a).toLowerCase() === 'belt');
    if (!keepBelt) {
        out.accessories = out.accessories.filter(a => accessoryType(a).toLowerCase() !== 'belt');
    } else if (!hasBelt) {
        out.accessories.push({ type: 'belt', color: '#4a2a12', size: 'medium' });
    }
}

function _randomizeSpeciesColors(out, rnd) {
    const sp = String(out.species ?? '').toLowerCase();
    if (sp === 'orc') {
        out.colors.skin = rnd() < 0.5 ? '#52943a' : '#c23e2c';
        return;
    }
    if (sp === 'lion') {
        const skins = ['#df9b3c', '#e6ad4e', '#c87e2c', '#eae0cc'];
        out.colors.skin = skins[Math.floor(rnd() * skins.length)];
        return;
    }
    if (sp === 'raccoon') {
        const skins = ['#747c88', '#68707c', '#888c94'];
        out.colors.skin = skins[Math.floor(rnd() * skins.length)];
        return;
    }
    if (out.template === 'humanoid') {
        out.colors.skin = _RAND_HUMAN_SKINS[Math.floor(rnd() * _RAND_HUMAN_SKINS.length)];
        out.colors.hair = _RAND_HAIR_COLS[Math.floor(rnd() * _RAND_HAIR_COLS.length)];
    }
}

function _randomizeSilhouetteAxes(out, rnd) {
    out.build = _RAND_BUILDS[Math.floor(rnd() * _RAND_BUILDS.length)];
    out.shoulder_width = _RAND_SHOULDERS[Math.floor(rnd() * _RAND_SHOULDERS.length)];
    out.height_scale = _RAND_HEIGHTS[Math.floor(rnd() * _RAND_HEIGHTS.length)];

    if (out.build !== 'skinny' && rnd() < 0.3) {
        out.belly = Number((0.06 + rnd() * 0.16).toFixed(2));
    }
    if (out.species !== 'lion' && out.species !== 'raccoon') {
        out.colors.hair_style = _RAND_HAIR_STYLES[Math.floor(rnd() * _RAND_HAIR_STYLES.length)];
    } else if (rnd() < 0.18) {
        out.colors.hair_style = 'hooded';
    }
    if (out.template === 'humanoid') {
        const outfits = ['', 'hoodie', 'open_jacket', 'tunic', 'armor', 'coat'];
        if (rnd() < 0.45) out.colors.outfit_style = outfits[Math.floor(rnd() * outfits.length)];
        const beards = ['', '', '', 'stubble', 'goatee', 'beard', 'full_beard'];
        out.colors.facial_hair = beards[Math.floor(rnd() * beards.length)];
    }
}

export function randomizeSpec(seed) {
    const hasSeed = seed !== undefined && seed !== null && String(seed) !== '';
    let seedStr;
    if (hasSeed) {
        seedStr = String(seed);
    } else {
        _randCounter += 1;
        seedStr = `rand:${Date.now()}:${_randCounter}:${Math.random()}`;
    }
    const rnd = seededRnd(seedStr);
    const idx = _pickNonRepeatingArchetype(rnd);

    const out = cloneSpec(SHOWCASE_ARCHETYPES[idx]);
    out.seed = seedStr;
    out.expression = EXPRESSIONS[Math.floor(rnd() * EXPRESSIONS.length)];
    out.pose = RAND_POSES[Math.floor(rnd() * RAND_POSES.length)];
    out.lighting = _RAND_LIGHTING[Math.floor(rnd() * _RAND_LIGHTING.length)];

    _randomizeSilhouetteAxes(out, rnd);
    _randomizeSpeciesColors(out, rnd);

    const newAccent = RAND_ACCENTS[Math.floor(rnd() * RAND_ACCENTS.length)];
    out.colors.accent = newAccent;
    out.colors.hood = newAccent;
    out.colors.eye = _RAND_EYES[Math.floor(rnd() * _RAND_EYES.length)];
    out.colors.shirt = mixColor(out.colors.shirt, newAccent, 0.25);
    if (out.species !== 'lion') {
        out.colors.hair = rnd() > 0.5 ? lighten(out.colors.hair, 0.08) : darken(out.colors.hair, 0.08);
    }
    _randomizeBelt(out, rnd);
    return out;
}
