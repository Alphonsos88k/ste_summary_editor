/**
 * @module codex-voxel-notes-body
 * Notes keywords for body and species: build, height, belly, shoulder width,
 * chibi proportion, and species/template swaps (robot, orc, lion, raccoon,
 * elf, monster, anthro, human).
 */

import { ensureAccessory } from './codex-voxel-notes-accessories.js';
import { eyePaletteFor, pickSpeciesEye } from './codex-voxel-palette.js';
import { accessoryType, seededRnd, wordRx } from './codex-voxel-spec-utils.js';

// ─── Notes keywords: build & height rules ─────────────────────────────────

// Clothing / hair words after "heavy" / "thin" describe the item, not the body
const _ITEM_AFTER = String.raw`(?![\s-]+(?:armou?r|plate|coat|cloak|boots?|robes?|mustache|moustache|beard|hair|eyebrows?|scarf|blade|sword))`;

/** @type {Array<[RegExp, string]>} */
const _NOTE_BUILD_RULES = [
    [new RegExp(String.raw`\b(fat|heavy|heavyset|rotund|obese|plump|portly|chubby|overweight|tubby|pudgy)\b${_ITEM_AFTER}`), 'fat'],
    [/\b(stocky|bulky|stout|burly|thickset|husky)\b/, 'stocky'],
    [/\b(muscular|muscled|buff|athletic|brawny|jacked|ripped|beefy|hulking)\b/, 'muscular'],
    [new RegExp(String.raw`\b(skinny|thin|slender|lanky|gaunt|wiry|scrawny|bony|emaciated)\b${_ITEM_AFTER}`), 'skinny'],
    [/\b(slim|petite|lean|svelte|willowy)\b/, 'slim'],
];

// "short hair" / "short fade" / "small shoulders" are not about height
const _NOT_BODY_AFTER = String.raw`(?![\s-]+(?:\w+[\s-]+)?(?:hair|haired|fade|mohawk|ponytail|braids?|bangs|beard|tail|sleeves?|cape|cloak|skirt|horns?|ears?|sword|blade|staff|shoulders?|belly|nose|eyes|hat|wings?))`;

/** @type {Array<[RegExp, number]>} */
const _NOTE_HEIGHT_RULES = [
    [/\b(giant|towering|very\s+tall|gigantic)\b/, 1.16],
    [new RegExp(String.raw`\b(tall|lanky|long[\s-]+legged)\b${_NOT_BODY_AFTER}`), 1.10],
    [/\b(tiny|mini|miniature|halfling|hobbit|gnome)\b/, 0.84],
    [new RegExp(String.raw`\b(short|compact|dwarf|dwarven|small)\b${_NOT_BODY_AFTER}`), 0.88],
    [/\b(petite)\b/, 0.90],
    [/\b(average\s+height|normal\s+height)\b/, 1.0],
];

const _BIG_BELLY = wordRx(['pot[- ]?belly', 'pot[- ]?bellied', String.raw`round\s+belly`, String.raw`beer\s+belly`, String.raw`big\s+belly`, String.raw`beer\s+gut`, 'gut', 'paunch']);

/** Default skin for monster kin named in the notes (colour words still override). */
const _MONSTER_SKINS = [
    { rx: /\bgoblins?\b/, skin: '#6a9a3a' },
    { rx: /\btrolls?\b/, skin: '#7a8a6a' },
    { rx: /\bogres?\b/, skin: '#9a8a5a' },
];

function _clearAnthroFromNonAnthro(out, text, noteAdded) {
    out.zones = {};
    if (!/\b(tails?|paws?|hooves|hoof|hoofed)\b/.test(text)) {
        out.accessories = out.accessories.filter(a => noteAdded?.has(a) || !['tail', 'antlers'].includes(accessoryType(a).toLowerCase()));
        if (out.colors.shoes_style === 'paws' || out.colors.shoes_style === 'hooves') {
            out.colors.shoes_style = 'boots';
        }
    }
}

function _applyOrcNotes(out, text, noteAdded) {
    out.template = 'monster';
    out.species = 'orc';
    if (/\b(red|crimson|scarlet|blood)\s+(?:\w+\s+)?orc\b/.test(text)) {
        out.colors.skin = '#c23e2c';
    } else if (/\b(green|emerald|olive)\s+(?:\w+\s+)?orc\b/.test(text) || !out.colors.skin) {
        out.colors.skin = '#52943a';
    } else if (out.colors.skin === '#eab580' || out.colors.skin === '#f0b984' || out.colors.skin === '#f5c69c') {
        out.colors.skin = '#52943a';
    }
    _clearAnthroFromNonAnthro(out, text, noteAdded);
    return true;
}

function _applyLionNotes(out, noteAdded) {
    out.template = 'anthro_biped';
    out.species = 'lion';
    out.colors.skin = '#df9b3c';
    out.colors.hair = '#6e2e10';
    out.colors.shoes_style = 'paws';
    out.colors.shoes = '#c88832';
    out.zones = { belly: '#f4d28a', face_mask: '#ebb65e', ear_inner: '#f2b890' };
    ensureAccessory(out, { type: 'tail', style: 'lion', color: '#df9b3c', size: 'large' }, noteAdded);
    return true;
}

function _applyRaccoonNotes(out, noteAdded) {
    out.template = 'anthro_biped';
    out.species = 'raccoon';
    out.colors.skin = '#747c88';
    out.colors.hair = '#3a3e48';
    out.colors.hair_style = 'bald';
    out.colors.shoes_style = 'paws';
    out.colors.shoes = '#3a3e48';
    out.zones = { belly: '#d8dce2', face_mask: '#d8dce4', ear_inner: '#3a3e48' };
    ensureAccessory(out, { type: 'tail', style: 'ringed', color: '#747c88', size: 'large' }, noteAdded);
    return true;
}

function _applyElfNotes(out, text, noteAdded) {
    const wasElf = out.species === 'elf';
    out.template = 'humanoid';
    out.species = 'elf';
    out.ears = 'elf';
    if (/\b(drow|dark[\s-]+elf)\b/.test(text)) {
        out.colors.skin = '#7b7290';
        out.colors.hair = '#eaeaf4';
    } else if (!wasElf || ['#52943a', '#c23e2c', '#df9b3c', '#747c88'].includes(out.colors.skin)) {
        out.colors.skin = '#f5c69c';
    }
    _clearAnthroFromNonAnthro(out, text, noteAdded);
    return true;
}

function _applySpeciesNotes(out, text, noteAdded) {
    if (/\b(robot|android|cyborg|mech|automaton)\b/.test(text)) {
        out.template = 'robot';
        out.species = '';
        _clearAnthroFromNonAnthro(out, text, noteAdded);
        return true;
    }
    if (/\borcs?\b/.test(text)) return _applyOrcNotes(out, text, noteAdded);
    if (/\b(lion|leonin|lioness)\b/.test(text)) return _applyLionNotes(out, noteAdded);
    if (/\b(raccoon|tanuki)\b/.test(text)) return _applyRaccoonNotes(out, noteAdded);
    if (/\b(elf|elven|elvish|drow)\b/.test(text)) return _applyElfNotes(out, text, noteAdded);
    if (/\b(monsters?|goblins?|trolls?|ogres?)\b/.test(text)) {
        out.template = 'monster';
        out.species = '';
        _clearAnthroFromNonAnthro(out, text, noteAdded);
        const kin = _MONSTER_SKINS.find(k => k.rx.test(text));
        if (kin) out.colors.skin = kin.skin;
        return true;
    }
    if (/\b(anthro|furry|fox|wolf|beastkin|kemonomimi)\b/.test(text)) {
        out.template = 'anthro_biped';
        out.species = '';
        if (/\b(fox|wolf)\b/.test(text)) {
            ensureAccessory(out, { type: 'tail', style: 'fluffy', color: out.colors.hair, size: 'large' }, noteAdded);
        }
        return true;
    }
    if (/\b(human|humanoid)\b/.test(text)) {
        out.template = 'humanoid';
        out.species = '';
        _clearAnthroFromNonAnthro(out, text, noteAdded);
        return true;
    }
    return false;
}

/** Species changed by the notes: drop inherited ears / off-species eyes. */
function _resetSpeciesDefaults(out, text, prevKey) {
    if (`${out.template}|${out.species ?? ''}` === prevKey) return;
    if (out.species !== 'elf') delete out.ears;
    if (!eyePaletteFor(out.species, out.template).includes(out.colors.eye)) {
        out.colors.eye = pickSpeciesEye(out.species, out.template, seededRnd(`eye|${text}`));
    }
}

/** Build keyword -> out.build (a new build drops the inherited belly). */
function _applyBuildNotes(out, text) {
    const hit = _NOTE_BUILD_RULES.find(([rx]) => rx.test(text));
    if (!hit) return false;
    if (out.build !== hit[1]) delete out.belly;
    out.build = hit[1];
    return true;
}

function _applyBellyAndShoulderNotes(out, text) {
    if (/\b(rotund|obese|huge\s+belly|massive\s+belly)\b/.test(text)) out.belly = 0.30;
    else if (_BIG_BELLY.test(text)) out.belly = 0.26;
    else if (/\b(chubby\s+belly|soft\s+belly|little\s+belly|small\s+belly)\b/.test(text)) out.belly = 0.14;
    else if (/\b(flat\s+stomach|flat\s+belly|six[\s-]+pack|abs)\b/.test(text)) out.belly = 0;

    if (/\b(heroic\s+shoulders?|ultra[- ]wide\s+shoulders?)\b/.test(text)) out.shoulder_width = 'heroic';
    else if (/\b(wide\s+shoulders?|broad[- ]shouldered|broad\s+shoulders?)\b/.test(text)) out.shoulder_width = 'wide';
    else if (/\b(narrow\s+shoulders?|slender\s+shoulders?|small\s+shoulders?)\b/.test(text)) out.shoulder_width = 'narrow';
    else if (/\b(normal\s+shoulders?|average\s+shoulders?)\b/.test(text)) out.shoulder_width = 'normal';
}

export function applyBuildAndTemplateNotes(out, text, noteAdded) {
    let swapped = _applyBuildNotes(out, text);
    const height = _NOTE_HEIGHT_RULES.find(([rx]) => rx.test(text));
    if (height) out.height_scale = height[1];
    _applyBellyAndShoulderNotes(out, text);

    if (/\b(chibi|miniature)\b/.test(text)) out.proportion = 'chibi';
    const prevKey = `${out.template}|${out.species ?? ''}`;
    if (_applySpeciesNotes(out, text, noteAdded)) {
        swapped = true;
        _resetSpeciesDefaults(out, text, prevKey);
    }
    return swapped;
}
