/**
 * @module codex-voxel-notes
 * enrichSpecFromNotes(): natural-language notes -> spec. Normalises the text
 * (negations, compound words), then runs the keyword passes in a fixed order:
 * body & species -> role presets -> hair (incl. hood/fade) / outfit / shoes ->
 * colour words -> accessories & appendages -> belt reconcile -> backdrop.
 * Later passes win, so an explicit note word always beats a species, role or
 * base-spec default.
 */

import { cloneSpec } from './codex-voxel-archetypes.js';
import { darken, lighten, mixColor } from './codex-voxel-color.js';
import { canonicalExpression, pickRandomExpression } from './codex-voxel-expressions.js';
import { applyAccessoryNotes } from './codex-voxel-notes-accessories.js';
import { applyBuildAndTemplateNotes } from './codex-voxel-notes-body.js';
import { applyColorWordNotes } from './codex-voxel-notes-colors.js';
import { applyRoleNotes } from './codex-voxel-notes-roles.js';
import { ensureAccentContrast } from './codex-voxel-palette.js';
import { RAND_ACCENTS, RAND_POSES } from './codex-voxel-randomize.js';
import { accessoryType, seededRnd, wordRx } from './codex-voxel-spec-utils.js';

// "braided beard" is facial hair, not braided head hair
const _NOT_BEARD_AFTER = String.raw`(?![\s-]+(?:\w+[\s-]+)?(?:beard|goatee|mustache|moustache))`;

/** "long hair", "long red hair", "long-haired", "hair is long" */
function _lengthHairRx(len) {
    return wordRx([String.raw`${len}[\s-]+(?:\w+[\s-]+)?hair`, String.raw`${len}[\s-]+haired`, String.raw`hair\s+(?:is\s+)?${len}`]);
}

/** Hair style rules, most specific first ("messy fade" -> fade). */
/** @type {Array<[RegExp, string]>} */
const _NOTE_HAIR_STYLES = [
    [/\b(bald|hairless|shaved[\s-]+head|shaven[\s-]+head|clean[\s-]+shaven[\s-]+head)\b/, 'bald'],
    [wordRx(['braids?', 'braided', 'plaits?', 'plaited', 'cornrows'], _NOT_BEARD_AFTER), 'braids'],
    [/\b(ponytails?|pigtails?)\b/, 'ponytail'],
    [/\b(mohawks?|mohican|fauxhawk|faux[\s-]+hawk)\b/, 'mohawk'],
    [/\b(fades?|faded|buzzed|buzz[\s-]?cut|crew[\s-]?cut|undercut|tapered|taper)\b/, 'fade'],
    [/\b(buns?|top[\s-]?knot|chignon)\b/, 'bun'],
    [/\b(spiky|spikes|spiked)[\s-]+hair\b|\bspiky\b/, 'spiky'],
    [/\b(curly|curls|afro|ringlets)\b/, 'curly'],
    [/\b(wavy|waves)\b/, 'wavy'],
    [/\b(flowing|windswept)\b/, 'flowing'],
    [/\b(bangs|fringe)\b/, 'bangs'],
    [/\b(messy|tousled|bedhead|shaggy|unkempt|scruffy)\b/, 'messy'],
    [_lengthHairRx('long'), 'long'],
    [_lengthHairRx('short'), 'short'],
];

/** @type {Array<[RegExp, string]>} */
const _NOTE_OUTFITS = [
    [/\b(open_jacket|open[\s-]+jacket|jackets?|leather[\s-]+jacket|vest)\b/, 'open_jacket'],
    [/\b(coats?|trench[\s-]?coat|overcoat|greatcoat|duster)\b/, 'coat'],
    [/\b(armou?r(?:ed)?|plate[\s-]+mail|chainmail|mail)\b/, 'armor'],
    [/\b(hoodies?|sweatshirt)\b/, 'hoodie'],
    [/\b(tunics?|robes?|robed|gown|dress)\b/, 'tunic'],
    [/\b(suspenders?|overalls|dungarees)\b/, 'suspenders'],
];

/** @type {Array<[RegExp, string, string]>} [rule, style, default colour] */
const _NOTE_SHOES = [
    [/\b(hooves|hoof|hoofed|cloven|goat[\s-]+legs?|satyr|faun)\b/, 'hooves', '#3a2a22'],
    [/\b(paws?|pawed|claws?|clawed|talons?)\b/, 'paws', ''],
    [/\b(barefoot|bare[\s-]+feet|bare[\s-]+foot|no_shoes?|no_boots?|shoeless|unshod)\b/, 'barefoot', ''],
    [/\b(sneakers?|trainers?|kicks)\b/, 'sneakers', ''],
    [/\b(boots?|booted)\b/, 'boots', ''],
];

/** @type {Array<[RegExp, string]>} */
const _NOTE_BACKDROPS = [
    [/\b(forest|woods|meadow|grove|jungle)\b/, 'forest'],
    [/\b(autumn|fall)\b/, 'autumn'],
    [/\b(castle|fortress|citadel)\b/, 'castle'],
    [/\b(dungeon|crypt|catacombs?)\b/, 'dungeon'],
    [/\b(lake|ocean|sea|beach|river|coast)\b/, 'lake'],
    [/\b(caves?|cavern|caverns)\b/, 'cave'],
    [/\b(clouds?|sky|heaven)\b/, 'clouds'],
    [/\b(city|urban|neon|downtown|street|cyberpunk)\b/, 'city neon'],
    [/\b(ice|snow|frozen|winter|tundra|arctic)\b/, 'ice'],
    [/\b(fire|lava|volcano|inferno|hell)\b/, 'fire'],
    [/\b(magic|arcane|mystic|enchanted)\b/, 'magic'],
    [/\b(gold|throne|palace|royal|treasure)\b/, 'gold'],
];

/**
 * Lower-case the notes and make keyword matching robust:
 * "no belt" / "without a belt" / "not wearing wings" -> `no_belt` / `no_wings`
 * (one token, so positive rules never fire), "pony tail" -> "ponytail".
 */
export function normalizeNotesText(notesText) {
    return String(notesText ?? '')
        .toLowerCase()
        .replace(/[’`]/g, "'")
        .replace(/\bpony\s+tails?\b/g, 'ponytail')
        .replace(/\bpig\s+tails?\b/g, 'pigtails')
        .replace(/\b(?:no|without|not|never|lacks?|lacking)\s+(?:(?:wearing|having|any|a|an|the)\s+)*([a-z]+)/g, 'no_$1');
}

function _applyHairStyleNotes(out, text) {
    let changed = false;
    if (/\b(hoods?|hooded|cowls?|cloaked)\b/.test(text)) {
        out.colors.hair_style = 'hooded';
        changed = true;
    } else {
        const hit = _NOTE_HAIR_STYLES.find(([rx]) => rx.test(text));
        if (hit) { out.colors.hair_style = hit[1]; changed = true; }
    }

    if (/\b(plaid|tartan|flannel)\b/.test(text)) out.colors.shirt_pattern = 'plaid';
    else if (/\b(stripes|striped)\b/.test(text)) out.colors.shirt_pattern = 'stripes';
    else if (/\b(checker|checkered|chequered)\b/.test(text)) out.colors.shirt_pattern = 'checker';
    return changed;
}

/** @type {Array<[RegExp, string]>} */
const _FACIAL_HAIR = [
    [wordRx(['full_beard', String.raw`(?:full|long|big|dwarf(?:ish|en)?)[\s-]+beard`, String.raw`braided[\s-]+(?:\w+[\s-]+)?beard`]), 'full_beard'],
    [/\b(beards?|bearded)\b/, 'beard'],
    [/\b(goatee)\b/, 'goatee'],
    [/\b(mustache|moustache|mustached)\b/, 'mustache'],
    [/\b(stubble|stubbly|five[\s-]+o'?clock)\b/, 'stubble'],
];

/** Facial hair the notes ask for ('' if none); dwarves default to a full beard. */
function _noteFacialHair(text) {
    const hit = _FACIAL_HAIR.find(([rx]) => rx.test(text));
    if (hit) return hit[1];
    return /\bdwar(?:f|ves|ven|fs)\b/.test(text) ? 'full_beard' : '';
}

function _applyFacialHairNotes(out, text, silhouetteSwapped) {
    const noBeard = /\bno_(beard|facial)\b|\b(beard[- ]?free|clean[- ]?shaven|beardless)\b/.test(text);
    const nonBeardRole = /\b(witch|elf|woman|girl|lady|female|princess|queen|sorceress|valkyrie|priestess)\b/.test(text);
    const anyRole = /\b(mage|wizard|rogue|knight|paladin|ranger|explorer|orc|lion|raccoon|ninja|assassin|archer|monk|pirate|scholar|berserker|warrior)\b/.test(text);

    const wanted = noBeard ? '' : _noteFacialHair(text);
    if (wanted) {
        out.colors.facial_hair = wanted;
        return;
    }
    if (noBeard || nonBeardRole || silhouetteSwapped || anyRole) {
        out.colors.facial_hair = '';
    }
}

function _setNoteOutfit(out, style) {
    out.colors.outfit_style = style;
    if (style === 'armor' && !out.colors.armor) out.colors.armor = '#8c96a4';
    // Sneakers clash with armour / robes / coats unless the notes ask for them
    if (style !== 'hoodie' && out.colors.shoes_style === 'sneakers') out.colors.shoes_style = 'boots';
}

function _applyOutfitNotes(out, text) {
    const hit = _NOTE_OUTFITS.find(([rx]) => rx.test(text));
    if (hit) {
        _setNoteOutfit(out, hit[1]);
        return true;
    }
    if (/\b(casual|streetwear|t-?shirt|tee)\b/.test(text)) {
        out.colors.outfit_style = /\b(t-?shirt|tee)\b/.test(text) ? '' : 'hoodie';
        if (!/\b(boots?|paws?|claws?|hooves|hoof|hoofed|barefoot|shoeless|unshod)\b/.test(text)) {
            out.colors.shoes_style = 'sneakers';
        }
        out.accessories = out.accessories.filter(a => !['armor_chest', 'shoulder_pad'].includes(accessoryType(a).toLowerCase()));
        return true;
    }
    return false;
}

function _applyShoeNotes(out, text) {
    const hit = _NOTE_SHOES.find(([rx]) => rx.test(text));
    if (!hit) return;
    const [, style, defaultColor] = hit;
    out.colors.shoes_style = style;
    // Hooves are horn, not a recoloured sneaker; colour words can still override
    if (defaultColor) out.colors.shoes = defaultColor;
}

/** First expression word in reading order (aliases, -ly / -ness forms). */
function _findExpression(text) {
    for (const tok of text.match(/[a-z_]+/g) ?? []) {
        const hit = canonicalExpression(tok);
        if (hit) return hit;
    }
    return '';
}

function _applyStyleAndExprNotes(out, text, silhouetteSwapped, noteAdded) {
    const hairChanged = _applyHairStyleNotes(out, text);
    const outfitChanged = _applyOutfitNotes(out, text);
    _applyShoeNotes(out, text);
    _applyFacialHairNotes(out, text, silhouetteSwapped || hairChanged || outfitChanged);
    applyColorWordNotes(out, text, noteAdded);

    const pose = RAND_POSES.find(p => new RegExp(`\\b${p}\\b`).test(text));
    if (pose) out.pose = pose;

    const expr = _findExpression(text);
    if (expr) out.expression = expr;
    return { hasExpr: Boolean(expr), outfitChanged };
}

/**
 * Belts are optional: notes can force one on/off; when the notes changed the
 * species or outfit, a base-spec belt only survives on outfits that suit it.
 */
function _reconcileBelt(out, text, noteAdded, changed) {
    if (/\bbelts?\b/.test(text) || !changed) return;
    const outfit = String(out.colors.outfit_style ?? '').toLowerCase();
    const casual = outfit === '' || outfit === 'hoodie' || outfit === 'suspenders';
    const raccoonNoArmor = out.species === 'raccoon' && outfit !== 'armor';
    if (casual || raccoonNoArmor) {
        out.accessories = out.accessories.filter(a => noteAdded.has(a) || accessoryType(a).toLowerCase() !== 'belt');
    }
}

function _applyBackdropNotes(out, text) {
    const matched = [];
    for (const [rx, name] of _NOTE_BACKDROPS) {
        if (rx.test(text) && !matched.includes(name)) matched.push(name);
        if (matched.length >= 2) break;
    }
    if (matched.length > 0) out.backdrop = matched;

    if (/\b(dramatic|noir|moody)\b/.test(text)) out.lighting = 'dramatic';
    else if (/\b(eerie|spooky|haunted|creepy)\b/.test(text)) out.lighting = 'eerie';
    else if (/\b(warm|sunset|autumn|golden[\s-]+hour)\b/.test(text)) out.lighting = 'warm';
    else if (/\b(cool|ice|winter|sky|moonlit)\b/.test(text)) out.lighting = 'cool';
}

function _applyNotesText(out, text, noteAdded) {
    const swapped = applyBuildAndTemplateNotes(out, text, noteAdded);
    const prevOutfit = out.colors.outfit_style;
    const roleHit = applyRoleNotes(out, text, noteAdded);
    const { hasExpr, outfitChanged } = _applyStyleAndExprNotes(out, text, swapped || roleHit, noteAdded);
    applyAccessoryNotes(out, text, noteAdded);
    // Second colour pass recolours items created above ("red hat", "black bat wings")
    applyColorWordNotes(out, text, noteAdded);
    _reconcileBelt(out, text, noteAdded, swapped || outfitChanged || out.colors.outfit_style !== prevOutfit);
    _applyBackdropNotes(out, text);
    return hasExpr;
}

export function enrichSpecFromNotes(spec, notesText, variationSeed) {
    const out = cloneSpec(spec);
    const text = normalizeNotesText(notesText);
    const noteAdded = new Set();
    const hasExplicitExpr = text.trim() ? _applyNotesText(out, text, noteAdded) : false;

    if (variationSeed !== undefined && variationSeed !== null && String(variationSeed) !== '') {
        const rnd = seededRnd(`enrich|${variationSeed}`);
        out.seed = String(variationSeed);
        // Keep a valid expression the base spec (random / LLM) already chose
        if (!hasExplicitExpr && !canonicalExpression(out.expression)) {
            out.expression = pickRandomExpression(rnd, '');
        }
        const swatch = RAND_ACCENTS[Math.floor(rnd() * RAND_ACCENTS.length)];
        out.colors.accent = mixColor(out.colors.accent || swatch, swatch, 0.25);
        out.colors.shirt = rnd() > 0.5 ? lighten(out.colors.shirt, 0.04) : darken(out.colors.shirt, 0.04);
        ensureAccentContrast(out.colors, rnd);
    }

    return out;
}
