/**
 * @module codex-voxel-notes-body
 * Notes keywords for body and species: build, height, belly, shoulder width,
 * chibi proportion, and species/template swaps (robot, orc, lion, raccoon,
 * elf, monster, anthro, human).
 */

import { ensureAccessory } from './codex-voxel-notes-accessories.js';
import { accessoryType } from './codex-voxel-spec-utils.js';

// ─── Notes keywords: build & height rules ─────────────────────────────────

/** @type {Array<[RegExp, string]>} */
const _NOTE_BUILD_RULES = [
    [/\b(fat|heavy|rotund|obese|plump|portly|chubby)\b/, 'fat'],
    [/\b(stocky|bulky|stout|burly)\b/, 'stocky'],
    [/\b(muscular|buff|athletic|brawny|jacked)\b/, 'muscular'],
    [/\b(skinny|thin|slender|lanky|gaunt|wiry)\b/, 'skinny'],
    [/\b(slim|petite|lean)\b/, 'slim'],
];

/** @type {Array<[RegExp, number]>} */
const _NOTE_HEIGHT_RULES = [
    [/\b(giant|towering|very\s+tall)\b/, 1.16],
    [/\b(tall|lanky)\b/, 1.10],
    [/\b(tiny|mini|miniature)\b/, 0.84],
    [/\b(short|compact|dwarf)\b/, 0.88],
    [/\b(petite)\b/, 0.90],
    [/\b(average\s+height|normal\s+height)\b/, 1.0],
];

function _clearAnthroFromNonAnthro(out, text, noteAdded) {
    out.zones = {};
    if (!/\b(tail|paws?|hooves|hoof)\b/.test(text)) {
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
    out.zones = { belly: '#d8dce2', face_mask: '#d8dce4', ear_inner: '#3a3e48' };
    ensureAccessory(out, { type: 'tail', style: 'ringed', color: '#747c88', size: 'large' }, noteAdded);
    return true;
}

function _applyElfNotes(out, text, noteAdded) {
    out.template = 'humanoid';
    out.species = 'elf';
    if (/\b(drow|dark\s+elf)\b/.test(text)) {
        out.colors.skin = '#7b7290';
        out.colors.hair = '#eaeaf4';
    } else if (out.species !== 'elf' || ['#52943a', '#c23e2c', '#df9b3c', '#747c88'].includes(out.colors.skin)) {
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
    if (/\b(monster|goblin|troll|ogre)\b/.test(text)) {
        out.template = 'monster';
        out.species = '';
        _clearAnthroFromNonAnthro(out, text, noteAdded);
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

export function applyBuildAndTemplateNotes(out, text, noteAdded) {
    let swapped = false;
    for (const [rx, build] of _NOTE_BUILD_RULES) {
        if (rx.test(text)) { out.build = build; swapped = true; break; }
    }
    for (const [rx, hs] of _NOTE_HEIGHT_RULES) {
        if (rx.test(text)) { out.height_scale = hs; break; }
    }
    if (/\b(potbelly|pot[- ]?belly|round\s+belly|beer\s+belly|rotund)\b/.test(text)) out.belly = 0.22;
    else if (/\b(chubby\s+belly|soft\s+belly)\b/.test(text)) out.belly = 0.12;
    else if (/\b(flat\s+stomach|flat\s+belly)\b/.test(text)) out.belly = 0;

    if (/\b(heroic\s+shoulders?|ultra[- ]wide\s+shoulders?)\b/.test(text)) out.shoulder_width = 'heroic';
    else if (/\b(wide\s+shoulders?|broad[- ]shouldered|broad\s+shoulders?)\b/.test(text)) out.shoulder_width = 'wide';
    else if (/\b(narrow\s+shoulders?|slender\s+shoulders?|small\s+shoulders?)\b/.test(text)) out.shoulder_width = 'narrow';
    else if (/\b(normal\s+shoulders?|average\s+shoulders?)\b/.test(text)) out.shoulder_width = 'normal';

    if (/\b(chibi|miniature)\b/.test(text)) out.proportion = 'chibi';
    if (_applySpeciesNotes(out, text, noteAdded)) swapped = true;
    return swapped;
}
