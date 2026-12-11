/**
 * @module codex-voxel-randomize
 * randomizeSpec(): seeded random character from the archetype roster —
 * non-repeating archetype / build / hair / expression picks, species skin and
 * eye palettes, contrast-guarded clothing colours, outfit-aware belt chance,
 * occasional palette-matched wings, re-rolled props, and a lighting/backdrop
 * pick that never hides the character (no green stage for green characters).
 */

import { SHOWCASE_ARCHETYPES, cloneSpec } from './codex-voxel-archetypes.js';
import { darken, lighten, mixColor } from './codex-voxel-color.js';
import { pickRandomExpression } from './codex-voxel-expressions.js';
import {
    ACCENT_PALETTE, BOTTOM_PALETTE, HAIR_PALETTE, TOP_PALETTE,
    colorDistance, ensurePaletteContrast, isGreenish, lightnessOf, pickContrasting, pickSpeciesEye, topSlot,
} from './codex-voxel-palette.js';
import { accessoryType, seededRnd } from './codex-voxel-spec-utils.js';
import { randomizeHeldProps, randomizeWings } from './codex-voxel-randomize-gear.js';

export const RAND_POSES = ['hero', 'action', 'floating', 'relaxed'];
export const RAND_ACCENTS = ACCENT_PALETTE.slice(0, 7);
const _RAND_BUILDS = ['skinny', 'slim', 'medium', 'muscular', 'stocky', 'fat'];
const _RAND_SHOULDERS = ['narrow', 'normal', 'wide', 'heroic'];
const _RAND_HEIGHTS = [0.86, 0.92, 1.0, 1.06, 1.12, 1.16];
const _RAND_HAIR_STYLES = ['messy', 'fade', 'bangs', 'long', 'short', 'spiky', 'curly', 'mohawk', 'ponytail', 'braids', 'bun', 'wavy', 'flowing', 'hooded'];
const _RAND_LIGHTING = ['standard', 'warm', 'cool', 'dramatic', 'eerie'];
const _RAND_BACKDROPS = ['forest', 'autumn', 'castle', 'dungeon', 'lake', 'cave', 'clouds', 'city neon', 'ice', 'magic', 'gold'];
const _HUMAN_SKINS = ['#f5c69c', '#eab580', '#d09058', '#a46438', '#683c20', '#f2d0b0'];
const _ELF_SKINS = ['#f5c69c', '#f2d8c0', '#e8b890', '#7b7290'];
const _ORC_SKINS = ['#52943a', '#62a040', '#3e7a3a', '#7a9a3e', '#c23e2c', '#a8402e', '#8a8c94'];
const _LION_SKINS = ['#df9b3c', '#e6ad4e', '#c87e2c', '#eae0cc'];
const _RACCOON_SKINS = ['#747c88', '#68707c', '#888c94'];
const _JACKET_PALETTE = ['#6e4726', '#4a2e1c', '#2e3e5a', '#3a3e48', '#5a4a2a', '#7a2e2a', '#2a4a3a', '#8a6a3a'];
const _ARMOR_PALETTE = ['#8c96a4', '#a8b0bc', '#6c7480', '#c8a040', '#7a5a3a', '#4a5468'];
const _HUMANOID_OUTFITS = ['', 'hoodie', 'open_jacket', 'tunic', 'armor', 'coat', 'suspenders'];
const _MONSTER_OUTFITS = ['tunic', 'armor', '', 'open_jacket'];
const _BEARDS = ['', '', '', 'stubble', 'goatee', 'beard', 'full_beard', 'mustache'];

/** Belt chance by outfit: casual looks go without, armour almost always has one. */
const _BELT_CHANCE = { '': 0, hoodie: 0, suspenders: 0, tunic: 0.25, open_jacket: 0.4, coat: 0.45, armor: 0.8 };

let _randCounter = 0;
/** Previous picks, so back-to-back randoms never repeat the same look. */
const _last = { archetype: -1, build: '', hair: '', expression: '', lighting: '', species: '' };

function _pick(list, rnd) { return list[Math.floor(rnd() * list.length)]; }

function _pickAvoiding(list, rnd, avoid) {
    const pool = list.filter(v => v !== avoid);
    return _pick(pool.length ? pool : list, rnd);
}

function _speciesKey(spec) { return `${spec.template}|${spec.species ?? ''}`; }

function _pickNonRepeatingArchetype(rnd) {
    const n = SHOWCASE_ARCHETYPES.length;
    const candidates = [];
    for (let i = 0; i < n; i++) {
        if (i !== _last.archetype) candidates.push(i);
    }
    const fresh = candidates.filter(i => _speciesKey(SHOWCASE_ARCHETYPES[i]) !== _last.species);
    const idx = _pick(fresh.length ? fresh : candidates, rnd);
    _last.archetype = idx;
    return idx;
}

function _randomizeBelt(out, rnd) {
    const outfit = String(out.colors?.outfit_style ?? '').toLowerCase();
    let chance = _BELT_CHANCE[outfit] ?? 0.3;
    if (out.species === 'raccoon' && outfit !== 'armor') chance = 0;
    const archetypeBelt = out.accessories.find(a => accessoryType(a).toLowerCase() === 'belt');
    out.accessories = out.accessories.filter(a => accessoryType(a).toLowerCase() !== 'belt');
    if (rnd() < chance) {
        const color = typeof archetypeBelt === 'object' && archetypeBelt?.color ? archetypeBelt.color : _pick(['#4a2a12', '#3a2418', '#5a3a1c', '#2a2420'], rnd);
        out.accessories.push({ type: 'belt', color, size: 'medium' });
    }
}

function _randomizeSpecies(out, rnd) {
    const sp = String(out.species ?? '').toLowerCase();
    if (sp === 'orc') {
        out.colors.skin = _pick(_ORC_SKINS, rnd);
        out.colors.hair = _pick(['#241c18', '#1e1c1a', '#3a2418', '#5a361c', '#eae6dc'], rnd);
    } else if (sp === 'lion') {
        out.colors.skin = _pick(_LION_SKINS, rnd);
        out.colors.hair = _pick(['#6e2e10', '#8c4e24', '#4a2414', '#b86a30'], rnd);
    } else if (sp === 'raccoon') {
        out.colors.skin = _pick(_RACCOON_SKINS, rnd);
    } else if (out.template === 'humanoid') {
        // Humanoid archetypes are sometimes elves, elves sometimes human
        const becomeElf = sp === 'elf' ? rnd() < 0.75 : rnd() < 0.22;
        out.species = becomeElf ? 'elf' : '';
        if (becomeElf) out.ears = 'elf';
        else delete out.ears;
        out.colors.skin = _pick(becomeElf ? _ELF_SKINS : _HUMAN_SKINS, rnd);
        out.colors.hair = _pick(HAIR_PALETTE, rnd);
    }
    out.colors.eye = pickSpeciesEye(out.species, out.template, rnd);
}

function _randomizeHair(out, rnd) {
    if (out.species === 'lion' || out.species === 'raccoon') {
        out.colors.hair_style = rnd() < 0.15 ? 'hooded' : out.colors.hair_style;
        return;
    }
    const style = _pickAvoiding(_RAND_HAIR_STYLES, rnd, _last.hair);
    out.colors.hair_style = style;
    _last.hair = style;
}

function _randomizeSilhouette(out, rnd) {
    out.build = _pickAvoiding(_RAND_BUILDS, rnd, _last.build);
    _last.build = out.build;
    out.shoulder_width = _pick(_RAND_SHOULDERS, rnd);
    out.height_scale = _pick(_RAND_HEIGHTS, rnd);
    delete out.belly;
    if (out.build === 'fat') out.belly = Number((0.24 + rnd() * 0.08).toFixed(2));
    else if (out.build === 'stocky' && rnd() < 0.5) out.belly = Number((0.10 + rnd() * 0.08).toFixed(2));
    else if (out.build === 'medium' && rnd() < 0.2) out.belly = Number((0.06 + rnd() * 0.08).toFixed(2));
}

function _randomizeOutfit(out, rnd) {
    if (out.template === 'humanoid') {
        if (rnd() < 0.65) out.colors.outfit_style = _pick(_HUMANOID_OUTFITS, rnd);
        out.colors.facial_hair = out.species === 'elf' ? '' : _pick(_BEARDS, rnd);
    } else if (out.species === 'orc' && rnd() < 0.5) {
        out.colors.outfit_style = _pick(_MONSTER_OUTFITS, rnd);
    }
    _randomizeOutfitLayers(out, rnd);
    _randomizeFootwear(out, rnd);
}

/** Armour plate / jacket colours for the outfits that show them. */
function _randomizeOutfitLayers(out, rnd) {
    const outfit = out.colors.outfit_style;
    const keepLionGold = out.species === 'lion' && out.colors.armor;
    if (outfit === 'armor' && !keepLionGold) out.colors.armor = _pick(_ARMOR_PALETTE, rnd);
    if (outfit === 'open_jacket' || outfit === 'coat') out.colors.jacket = _pick(_JACKET_PALETTE, rnd);
}

/** Casual looks lean to sneakers, everything else to boots; paws stay paws. */
function _randomizeFootwear(out, rnd) {
    if (out.colors.shoes_style === 'paws') return;
    const outfit = out.colors.outfit_style;
    const casual = outfit === '' || outfit === 'hoodie';
    out.colors.shoes_style = casual && rnd() < 0.6 ? 'sneakers' : 'boots';
    out.colors.shoes = casual ? _pick(['#c83c3c', '#eae4d4', '#3a6ec8', '#2a2a30', '#2a7a78'], rnd) : _pick(['#3e2412', '#2e2014', '#4a3020', '#24242c'], rnd);
}

function _randomizeClothColors(out, rnd) {
    const c = out.colors;
    c.shirt = rnd() < 0.8 ? _pick(TOP_PALETTE, rnd) : mixColor(c.shirt, _pick(TOP_PALETTE, rnd), 0.4);
    if (rnd() < 0.7) c.pants = _pick(BOTTOM_PALETTE, rnd);
    c.accent = _pick(ACCENT_PALETTE, rnd);
    c.pattern_color = c.accent;
    c.shirt_pattern = rnd() < 0.15 ? _pick(['plaid', 'stripes', 'checker'], rnd) : '';
    const keepHair = out.species === 'lion' || out.species === 'raccoon';
    if (!keepHair) c.hair = rnd() > 0.5 ? lighten(c.hair, 0.06) : darken(c.hair, 0.06);
    ensurePaletteContrast(c, rnd, { keepHair });
    const top = c[topSlot(c)];
    c.hood = colorDistance(c.accent, c.skin) > 0.14 && rnd() < 0.5 ? c.accent : pickContrasting(TOP_PALETTE, [c.skin, top], 0.12, rnd);
}

/** Readable stage: no green/eerie stage behind a green character, no dark stage for a dark palette. */
function _randomizeStage(out, rnd) {
    const c = out.colors;
    const top = c[topSlot(c)];
    const greenChar = [c.skin, top, c.pants].filter(isGreenish).length >= 1;
    const darkChar = (lightnessOf(c.skin) + lightnessOf(top) + lightnessOf(c.pants)) / 3 < 0.42;
    const lightPool = _RAND_LIGHTING.filter(l => l !== _last.lighting
        && !(greenChar && l === 'eerie') && !(darkChar && (l === 'dramatic' || l === 'eerie')));
    out.lighting = _pick(lightPool.length ? lightPool : ['standard'], rnd);
    _last.lighting = out.lighting;

    const backPool = _RAND_BACKDROPS.filter(b => !(greenChar && b === 'forest') && !(darkChar && (b === 'dungeon' || b === 'cave')));
    const archetypeOk = (out.backdrop ?? []).every(b => backPool.includes(b));
    if (!archetypeOk || rnd() < 0.55) {
        const first = _pick(backPool, rnd);
        out.backdrop = rnd() < 0.3 ? [first, _pickAvoiding(backPool, rnd, first)] : [first];
    }
}

function _makeSeedString(seed) {
    if (seed !== undefined && seed !== null && String(seed) !== '') return String(seed);
    _randCounter += 1;
    return `rand:${Date.now()}:${_randCounter}:${Math.random()}`;
}

export function randomizeSpec(seed) {
    const seedStr = _makeSeedString(seed);
    const rnd = seededRnd(seedStr);
    const idx = _pickNonRepeatingArchetype(rnd);

    const out = cloneSpec(SHOWCASE_ARCHETYPES[idx]);
    out.seed = seedStr;
    out.expression = pickRandomExpression(rnd, _last.expression);
    _last.expression = out.expression;
    out.pose = _pick(RAND_POSES, rnd);

    _randomizeSilhouette(out, rnd);
    _randomizeSpecies(out, rnd);
    _randomizeHair(out, rnd);
    _randomizeOutfit(out, rnd);
    _randomizeClothColors(out, rnd);
    _last.species = _speciesKey(out);
    randomizeHeldProps(out, rnd);
    randomizeWings(out, rnd, { winged: /valkyrie|angel|fairy/i.test(out.name ?? '') });
    _randomizeBelt(out, rnd);
    _randomizeStage(out, rnd);
    return out;
}
