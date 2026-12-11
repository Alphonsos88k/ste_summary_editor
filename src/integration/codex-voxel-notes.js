/**
 * @module codex-voxel-notes
 * enrichSpecFromNotes(): natural-language notes -> spec. Orchestrates the
 * keyword passes and owns the hair style (incl. hood/fade), facial hair,
 * outfit, shoe (hooves/paws/boots), pose, expression, backdrop and lighting
 * keywords.
 */

import { cloneSpec } from './codex-voxel-archetypes.js';
import { darken, lighten, mixColor } from './codex-voxel-color.js';
import { EXPRESSIONS, EXPRESSION_ALIASES } from './codex-voxel-expressions.js';
import { applyAccessoryNotes } from './codex-voxel-notes-accessories.js';
import { applyBuildAndTemplateNotes } from './codex-voxel-notes-body.js';
import { applyColorWordNotes } from './codex-voxel-notes-colors.js';
import { RAND_ACCENTS, RAND_POSES } from './codex-voxel-randomize.js';
import { accessoryType, seededRnd } from './codex-voxel-spec-utils.js';

const _NOTE_HAIR_STYLES = [
    'bald', 'hooded', 'braids', 'ponytail', 'mohawk', 'spiky',
    'curly', 'wavy', 'flowing', 'messy', 'fade', 'bangs', 'bun', 'long', 'short',
];

/** @type {Array<[RegExp, string]>} */
const _NOTE_OUTFITS = [
    [/\b(open_jacket|open jacket|jacket)\b/, 'open_jacket'],
    [/\b(coat|trenchcoat|overcoat)\b/, 'coat'],
    [/\b(armor|armour|knight|plate)\b/, 'armor'],
    [/\b(hoodie)\b/, 'hoodie'],
    [/\b(tunic|robe)\b/, 'tunic'],
    [/\b(suspenders?)\b/, 'suspenders'],
];

/** @type {Array<[RegExp, string]>} */
const _NOTE_SHOES = [
    [/\b(hooves|hoof)\b/, 'hooves'],
    [/\b(paws|paw)\b/, 'paws'],
    [/\b(sneakers?)\b/, 'sneakers'],
    [/\b(boots?)\b/, 'boots'],
];

/** @type {Array<[RegExp, string]>} */
const _NOTE_BACKDROPS = [
    [/\b(forest|woods|meadow)\b/, 'forest'],
    [/\b(autumn|fall)\b/, 'autumn'],
    [/\b(castle|fortress|citadel)\b/, 'castle'],
    [/\b(dungeon|crypt)\b/, 'dungeon'],
    [/\b(lake|ocean|sea|beach|river)\b/, 'lake'],
    [/\b(cave|cavern)\b/, 'cave'],
    [/\b(clouds?|sky|heaven)\b/, 'clouds'],
    [/\b(city|urban|neon|downtown|street)\b/, 'city neon'],
    [/\b(ice|snow|frozen|winter|tundra|arctic)\b/, 'ice'],
    [/\b(fire|lava|volcano|inferno|hell)\b/, 'fire'],
    [/\b(magic|arcane|mystic)\b/, 'magic'],
    [/\b(gold|throne|palace|royal)\b/, 'gold'],
];

function _applyHairStyleNotes(out, text) {
    let changed = false;
    if (/\b(hood|hooded|cowl|cloaked)\b/.test(text)) {
        out.colors.hair_style = 'hooded';
        changed = true;
    } else {
        const hairMatch = _NOTE_HAIR_STYLES.find(s => new RegExp(`\\b${s}\\b`).test(text));
        if (hairMatch) { out.colors.hair_style = hairMatch; changed = true; }
        else if (/\b(buzzed|buzzcut|taper)\b/.test(text)) { out.colors.hair_style = 'fade'; changed = true; }
        else if (/\bfringe\b/.test(text)) { out.colors.hair_style = 'bangs'; changed = true; }
        else if (/\b(tousled|bedhead)\b/.test(text)) { out.colors.hair_style = 'messy'; changed = true; }
    }

    if (/\b(plaid|tartan|flannel)\b/.test(text)) out.colors.shirt_pattern = 'plaid';
    else if (/\b(stripes|striped)\b/.test(text)) out.colors.shirt_pattern = 'stripes';
    else if (/\b(checker|checkered)\b/.test(text)) out.colors.shirt_pattern = 'checker';
    return changed;
}

function _applyFacialHairNotes(out, text, silhouetteSwapped) {
    /** @type {Array<[RegExp, string]>} */
    const facialMap = [
        [/\b(full_beard|full beard|dwarf beard|long beard)\b/, 'full_beard'],
        [/\b(beard|bearded)\b/, 'beard'],
        [/\b(goatee)\b/, 'goatee'],
        [/\b(mustache|moustache)\b/, 'mustache'],
        [/\b(stubble)\b/, 'stubble'],
    ];
    const noBeard = /\b(no\s+beard|beard[- ]?free|clean[- ]?shaven|clean|shaved)\b/.test(text);
    const nonBeardRole = /\b(witch|elf|woman|girl|lady|female|princess|queen|sorceress|valkyrie)\b/.test(text);
    const anyRole = /\b(mage|wizard|rogue|knight|paladin|ranger|explorer|orc|lion|raccoon|ninja|assassin|archer|monk|pirate|scholar|berserker|warrior)\b/.test(text);

    if (!noBeard) {
        for (const [rx, kind] of facialMap) {
            if (rx.test(text)) { out.colors.facial_hair = kind; return; }
        }
    }
    if (noBeard || nonBeardRole || silhouetteSwapped || anyRole) {
        out.colors.facial_hair = '';
    }
}

function _applyOutfitNotes(out, text) {
    for (const [rx, style] of _NOTE_OUTFITS) {
        if (rx.test(text)) {
            out.colors.outfit_style = style;
            if (style === 'armor' && !out.colors.armor) out.colors.armor = '#8c96a4';
            return true;
        }
    }
    if (/\bcasual\b/.test(text)) {
        out.colors.outfit_style = /\b(t-?shirt|tee)\b/.test(text) ? '' : 'hoodie';
        if (!/\b(boots?|paws?|hooves)\b/.test(text)) out.colors.shoes_style = 'sneakers';
        out.accessories = out.accessories.filter(a => !['armor_chest', 'shoulder_pad', 'belt'].includes(accessoryType(a).toLowerCase()));
        return true;
    }
    return false;
}

function _applyStyleAndExprNotes(out, text, silhouetteSwapped, noteAdded) {
    const hairChanged = _applyHairStyleNotes(out, text);
    const outfitChanged = _applyOutfitNotes(out, text);

    for (const [rx, style] of _NOTE_SHOES) {
        if (rx.test(text)) { out.colors.shoes_style = style; break; }
    }

    _applyFacialHairNotes(out, text, silhouetteSwapped || hairChanged || outfitChanged);
    applyColorWordNotes(out, text, noteAdded);

    for (const pose of RAND_POSES) {
        if (new RegExp(`\\b${pose}\\b`).test(text)) { out.pose = pose; break; }
    }

    const exprTerms = [...EXPRESSIONS, ...Object.keys(EXPRESSION_ALIASES)];
    const exprHit = exprTerms.find(e => new RegExp(`\\b${e}\\b`).test(text));
    if (exprHit) {
        out.expression = EXPRESSION_ALIASES[exprHit] ?? exprHit;
        return true;
    }
    return false;
}

function _applyBackdropNotes(out, text) {
    const matched = [];
    for (const [rx, name] of _NOTE_BACKDROPS) {
        if (rx.test(text) && !matched.includes(name)) matched.push(name);
        if (matched.length >= 2) break;
    }
    if (matched.length > 0) out.backdrop = matched;

    if (/\b(dramatic|dark|noir)\b/.test(text)) out.lighting = 'dramatic';
    else if (/\b(eerie|spooky|haunted)\b/.test(text)) out.lighting = 'eerie';
    else if (/\b(warm|sunset|autumn)\b/.test(text)) out.lighting = 'warm';
    else if (/\b(cool|ice|winter|sky)\b/.test(text)) out.lighting = 'cool';
}

export function enrichSpecFromNotes(spec, notesText, variationSeed) {
    const out = cloneSpec(spec);
    const text = String(notesText ?? '').toLowerCase();
    const noteAdded = new Set();
    let hasExplicitExpr = false;

    if (text.trim()) {
        const swapped = applyBuildAndTemplateNotes(out, text, noteAdded);
        hasExplicitExpr = _applyStyleAndExprNotes(out, text, swapped, noteAdded);
        applyAccessoryNotes(out, text, noteAdded);
        _applyBackdropNotes(out, text);
    }

    if (variationSeed !== undefined && variationSeed !== null && String(variationSeed) !== '') {
        const rnd = seededRnd(`enrich|${variationSeed}`);
        out.seed = String(variationSeed);
        if (!hasExplicitExpr) {
            out.expression = EXPRESSIONS[Math.floor(rnd() * EXPRESSIONS.length)];
        }
        const swatch = RAND_ACCENTS[Math.floor(rnd() * RAND_ACCENTS.length)];
        out.colors.accent = mixColor(out.colors.accent || swatch, swatch, 0.45);
        out.colors.shirt = rnd() > 0.5 ? lighten(out.colors.shirt, 0.04) : darken(out.colors.shirt, 0.04);
    }

    return out;
}
