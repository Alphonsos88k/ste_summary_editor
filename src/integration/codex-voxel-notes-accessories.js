/**
 * @module codex-voxel-notes-accessories
 * Notes keywords for accessories and appendages: belt / no belt, worn items
 * (incl. witch hat), held props, wings (only when the notes mention wings),
 * tails, ears (elf/orc/...) and tusk/mane/mask/muzzle flags.
 * ensureAccessory() de-duplicates slots. Negated phrases arrive pre-joined
 * as `no_<word>` (see normalizeNotesText in codex-voxel-notes.js).
 */

import { darken } from './codex-voxel-color.js';
import { hueChroma } from './codex-voxel-palette.js';
import { accessoryType, wordRx } from './codex-voxel-spec-utils.js';

/** Words that mean the notes asked for wings (anything else strips them). */
export const WING_WORDS = wordRx(['wings?', 'winged', 'angel(?:ic|s)?', 'valkyries?', 'fair(?:y|ies)', 'fae', 'pixies?', 'seraph(?:im)?']);

const _WITCH_HAT = wordRx(["witch(?:es|'?s)?", "wizard(?:'?s)?", 'pointy', 'pointed', "sorcerer(?:'?s)?", 'conical'].map(w => `${w}[\\s-]+hats?`));

function _wingSlot(acc) {
    if (typeof acc !== 'object' || acc === null) return 'back';
    const st = String(acc.style ?? '').toLowerCase();
    return (st.includes('valkyrie') || acc.position === 'head_top') ? 'head_top' : 'back';
}

function _isType(a, type) { return accessoryType(a).toLowerCase() === type; }

export function ensureAccessory(out, accObj, noteAdded) {
    const type = String(accObj.type || '').toLowerCase();
    const slot = type === 'wings' ? _wingSlot(accObj) : '';
    const hand = accObj.position === 'left_hand' || accObj.position === 'right_hand' ? accObj.position : '';

    out.accessories = out.accessories.filter(a => {
        const aType = accessoryType(a).toLowerCase();
        if (aType === type) {
            if (type !== 'wings') return false;
            return _wingSlot(a) !== slot;
        }
        const sameHandConflict = Boolean(hand) && typeof a === 'object' && a !== null && a.position === hand && !noteAdded?.has(a);
        return !sameHandConflict;
    });
    out.accessories.unshift(accObj);
    noteAdded?.add(accObj);
}

/** Red-skinned characters get a demon tail in their own (darker) skin tone. */
export function demonTailColor(skin, fallback) {
    if (!skin) return fallback;
    const { hue, chroma } = hueChroma(skin);
    const reddish = chroma > 0.1 && (hue < 45 || hue > 340);
    return reddish ? darken(skin, 0.18) : fallback;
}

// "<kind> tail", "<kind>-like tail", "long <kind> tail" ... (one optional word between)
const _tailRx = kinds => new RegExp(`\\b(${kinds})(?:[\\s-]+\\w+)?[\\s-]+tails?\\b`);

function _applyTailStyleNotes(out, text, noteAdded) {
    /** @type {Array<[RegExp, string, string, string]>} */
    const tailRules = [
        [_tailRx('ringed|striped|raccoon'),               'ringed', out.colors.skin || '#747c88', 'large'],
        [_tailRx('lion|tufted|cow|bull'),                  'lion',   out.colors.skin || '#df9b3c', 'large'],
        [_tailRx('demon|devil|demonic|spade|spaded|imp|succubus'), 'demon', demonTailColor(out.colors.skin, '#7a1c28'), 'large'],
        [_tailRx('dragon|lizard|reptile|scaly|kobold'),    'demon',  out.colors.skin || '#3e7a3a', 'large'],
        [_tailRx('bob|short|deer|bunny|rabbit|stubby'),    'bob',    out.colors.skin, 'small'],
        [_tailRx('fluffy|bushy|fox|wolf|cat|dog|squirrel'), 'fluffy', out.colors.hair || out.colors.skin, 'large'],
    ];
    for (const [rx, style, color, size] of tailRules) {
        if (rx.test(text)) {
            ensureAccessory(out, { type: 'tail', style, color, size }, noteAdded);
            return;
        }
    }
    if (/\b(tails?|tailed)\b/.test(text) && !out.accessories.some(a => _isType(a, 'tail'))) {
        ensureAccessory(out, { type: 'tail', color: out.colors.hair || out.colors.skin, size: 'medium' }, noteAdded);
    }
}

function _applyComposableAppendageNotes(out, text, noteAdded) {
    /** @type {Array<[RegExp, string]>} */
    const earMap = [
        [/\b(elf|elfin|elven|elvish|pointy|pointed|fae)[\s-]+ears?\b/, 'elf'],
        [/\b(orc|orcish)[\s-]+ears?\b/, 'orc'],
        [/\blion[\s-]+ears?\b/, 'lion'],
        [/\braccoon[\s-]+ears?\b/, 'raccoon'],
        [/\b(cat|kitty|feline|fox|wolf|dog|animal)[\s-]+ears?\b/, 'cat'],
        [/\b(human|round|normal)[\s-]+ears?\b/, 'human'],
    ];
    for (const [rx, kind] of earMap) {
        if (rx.test(text)) { out.ears = kind; break; }
    }
    /** @type {Array<[string, RegExp, RegExp]>} */
    const flagRules = [
        ['tusks',       /\bno_tusks?\b/,                      /\btusk(?:s|ed)?\b/],
        ['mane',        /\bno_manes?\b/,                      /\bmanes?\b/],
        ['bandit_mask', /\bno_(?:bandit_)?masks?\b/,          /\b(bandit|eye)[\s-]+masks?\b/],
        ['muzzle',      /\bno_(?:muzzles?|snouts?)\b|\bhuman[\s-]+face\b/, /\b(muzzles?|snouts?)\b/],
    ];
    for (const [prop, offRx, onRx] of flagRules) {
        if (offRx.test(text)) out[prop] = false;
        else if (onRx.test(text)) out[prop] = true;
    }
    if (/\bno_tails?\b|\btailless\b/.test(text)) {
        out.accessories = out.accessories.filter(a => !_isType(a, 'tail'));
    } else {
        _applyTailStyleNotes(out, text, noteAdded);
    }
}

function _applyHeadwearNotes(out, text, noteAdded) {
    // A role (witch / wizard) may already have placed a (recoloured) witch hat
    const roleHat = out.accessories.some(a => noteAdded?.has(a) && _isType(a, 'witch_hat'));
    if (!roleHat && _WITCH_HAT.test(text)) {
        const color = /\bwizard/.test(text) ? '#2e3e7a' : '#2a2232';
        ensureAccessory(out, { type: 'witch_hat', color, size: 'medium' }, noteAdded);
    } else if (!roleHat && /\bhats?\b/.test(text)) {
        ensureAccessory(out, { type: 'hat', color: out.colors.hair, size: 'medium' }, noteAdded);
    }
    // A note-chosen hat / hood replaces headwear inherited from the base spec
    const hasNoteHat = out.accessories.some(a => noteAdded?.has(a) && (_isType(a, 'witch_hat') || _isType(a, 'hat')));
    if (hasNoteHat || out.colors.hair_style === 'hooded') {
        out.accessories = out.accessories.filter(a => noteAdded?.has(a) || !['hat', 'crown', 'witch_hat'].includes(accessoryType(a).toLowerCase()));
    }
    if (out.accessories.some(a => _isType(a, 'witch_hat'))) {
        out.accessories = out.accessories.filter(a => !_isType(a, 'hat'));
    }
}

/** Angel wings for "angel" / plain "wings"; a lone "valkyrie" only gets head plumes. */
function _wantsAngelWings(text) {
    if (/\b(angel(?:ic|s)?|seraph(?:im)?)\b/.test(text)) return true;
    return /\b(wings?|winged)\b/.test(text);
}

function _applyWingNotes(out, text, noteAdded) {
    // Notes describe the character: wings only when the notes ask for them
    if (!WING_WORDS.test(text) || /\bno_wings?\b|\bwingless\b/.test(text)) {
        out.accessories = out.accessories.filter(a => noteAdded?.has(a) || !_isType(a, 'wings'));
        return;
    }
    if (/\bvalkyries?\b/.test(text)) {
        ensureAccessory(out, { type: 'wings', style: 'valkyrie', color: '#f5d268', size: 'medium', position: 'head_top' }, noteAdded);
    }
    if (/\b(demon|demonic|devil|bat|dragon|succubus)[\s-]+wings?\b/.test(text)) {
        const style = /\bbat[\s-]+wings?/.test(text) ? 'bat' : 'demon';
        ensureAccessory(out, { type: 'wings', style, color: style === 'bat' ? '#3a2a34' : '#7a1c30', size: 'large' }, noteAdded);
    } else if (/\b(fair(?:y|ies)|fae|pixies?|butterfly|insect)\b/.test(text)) {
        ensureAccessory(out, { type: 'wings', style: 'fairy', color: '#7ce8ff', size: 'medium' }, noteAdded);
    } else if (_wantsAngelWings(text)) {
        ensureAccessory(out, { type: 'wings', style: 'angel', color: '#faf4e6', size: 'large' }, noteAdded);
    }
}

export function applyAccessoryNotes(out, text, noteAdded) {
    const noBelt = /\bno_belts?\b|\bbeltless\b/.test(text);
    if (noBelt) out.accessories = out.accessories.filter(a => !_isType(a, 'belt'));

    /** @type {Array<{ rx: RegExp, item: Record<string, any> }>} */
    const simpleAcc = [
        { rx: /\b(glasses|spectacles|monocle)\b/, item: { type: 'glasses', color: '#24242c', size: 'medium' } },
        { rx: /\b(scarf|scarves|bandana)\b/, item: { type: 'scarf', color: out.colors.accent || '#c84028', size: 'medium' } },
        { rx: /\b(crowns?|tiaras?|circlet)\b/, item: { type: 'crown', color: '#f0c040', size: 'medium' } },
        { rx: /\b(halo)\b/, item: { type: 'halo', color: '#ffe470', size: 'medium' } },
        { rx: /\b(antlers?)\b/, item: { type: 'antlers', color: '#c8a66e', size: 'large' } },
        { rx: /\b(horns?|horned)\b/, item: { type: 'horns', color: '#d8ccb8', size: 'medium' } },
        { rx: /\b(capes?|cloaks?|mantle)\b/, item: { type: 'cape', color: out.colors.accent || '#b82838', size: 'medium' } },
        { rx: /\b(necklace|amulet|pendant|talisman)\b/, item: { type: 'necklace', color: out.colors.accent || '#f0c040', size: 'medium' } },
        { rx: /\b(gloves?|gauntlets?)\b/, item: { type: 'gloves', color: out.colors.shoes || '#3e2412', size: 'medium' } },
        { rx: /\b(shoulder_pad|shoulder[\s-]+pads?|pauldrons?)\b/, item: { type: 'shoulder_pad', color: out.colors.armor || out.colors.accent || '#7b8598', size: 'medium' } },
        { rx: /\b(swords?|blades?|katanas?|greatswords?|sabres?|sabers?|rapiers?)\b/, item: { type: 'sword', color: out.colors.accent || '#5cc8ff', size: 'medium', position: 'right_hand' } },
        { rx: /\b(daggers?|knife|knives)\b/, item: { type: 'dagger', color: out.colors.accent || '#38d8c8', size: 'medium', position: 'right_hand' } },
        { rx: /\b(woodaxe|battleaxes?|hatchets?|axes?)\b/, item: { type: 'battleaxe', color: out.colors.accent || '#d8a438', size: 'medium', position: 'right_hand' } },
        { rx: /\b(staff|staves|wands?|rods?|scepters?|sceptres?)\b/, item: { type: 'staff', color: out.colors.accent || '#5cc8ff', size: 'medium', position: 'right_hand' } },
        { rx: /\b(shields?|bucklers?)\b/, item: { type: 'shield', color: out.colors.accent || '#3c68b8', size: 'medium', position: 'left_hand' } },
        { rx: /\b(books?|tomes?|grimoires?|spellbooks?|codex)\b/, item: { type: 'book', color: out.colors.accent || '#8c3228', size: 'medium', position: 'left_hand' } },
        { rx: /\b(lanterns?|lamps?)\b/, item: { type: 'lantern', color: '#e89828', size: 'medium', position: 'left_hand' } },
    ];
    for (const { rx, item } of simpleAcc) {
        if (rx.test(text)) ensureAccessory(out, item, noteAdded);
    }
    if (!noBelt && /\bbelts?\b/.test(text)) {
        ensureAccessory(out, { type: 'belt', color: '#4a2a10', size: 'medium' }, noteAdded);
    }
    _applyHeadwearNotes(out, text, noteAdded);
    _applyComposableAppendageNotes(out, text, noteAdded);
    _applyWingNotes(out, text, noteAdded);
}
