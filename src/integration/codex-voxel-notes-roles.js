/**
 * @module codex-voxel-notes-roles
 * Notes keywords for character roles (witch, wizard, knight, rogue, pirate,
 * demon ...). A role fills in what the notes left open — outfit, shoes,
 * signature headwear / prop / appendages and a fitting palette — but never
 * overrides anything the notes name explicitly (explicit outfit, colour or
 * item words run after or win over role defaults).
 */

import { demonTailColor, ensureAccessory } from './codex-voxel-notes-accessories.js';
import { accessoryType, wordRx } from './codex-voxel-spec-utils.js';

/**
 * @typedef {Object} RolePreset
 * @property {RegExp} rx
 * @property {string} [outfit]       outfit_style when the notes name none
 * @property {string} [shoes]        shoes_style when the notes name none
 * @property {Record<string,string>} [colors]  palette defaults (shirt/pants/accent/hood)
 * @property {Array<Record<string, any>>} [items]  accessories added if missing
 * @property {boolean} [beardless]
 */

/** @type {RolePreset[]} */
const _ROLES = [
    {
        rx: /\b(witch(?:es)?|hag|coven)\b/,
        outfit: 'tunic', shoes: 'boots', beardless: true,
        colors: { shirt: '#3e2a4e', pants: '#2a2430', accent: '#8ce05a', hood: '#24222c' },
        items: [{ type: 'witch_hat', color: '#2a2232', size: 'medium' }],
    },
    {
        rx: /\b(wizards?|sorcer(?:er|ers|ess)|warlocks?|magus)\b/,
        outfit: 'tunic', shoes: 'boots',
        colors: { shirt: '#2e3e7a', accent: '#f0c040', hood: '#2e3e7a' },
        items: [{ type: 'witch_hat', color: '#2e3e7a', size: 'medium' }, { type: 'staff', color: '#5cc8ff', size: 'medium', position: 'right_hand' }],
    },
    {
        rx: /\b(mages?|necromancers?|druids?|shamans?|clerics?|priests?|priestess)\b/,
        outfit: 'tunic', shoes: 'boots',
        items: [{ type: 'staff', color: '#5cc8ff', size: 'medium', position: 'right_hand' }],
    },
    {
        rx: /\b(knights?|paladins?|templars?|guards?|soldiers?|crusaders?)\b/,
        outfit: 'armor', shoes: 'boots',
        items: [{ type: 'sword', color: '#c8d0dc', size: 'medium', position: 'right_hand' }, { type: 'belt', color: '#4a2a12', size: 'medium' }],
    },
    {
        rx: /\b(rogues?|thie(?:f|ves)|assassins?|ninjas?|bandits?|spies|spy)\b/,
        outfit: 'hoodie', shoes: 'boots',
        colors: { shirt: '#3b4c68', pants: '#2c303a' },
        items: [{ type: 'dagger', color: '#38d8c8', size: 'medium', position: 'right_hand' }],
    },
    {
        rx: /\b(pirates?|buccaneers?|corsairs?)\b/,
        outfit: 'coat', shoes: 'boots',
        items: [{ type: 'sword', color: '#d8a438', size: 'medium', position: 'right_hand' }, { type: 'belt', color: '#3a2418', size: 'medium' }],
    },
    {
        rx: /\b(dwar(?:f|ves|ven)|dwarfs)\b/,
        shoes: 'boots',
        items: [{ type: 'belt', color: '#4a2a12', size: 'medium' }],
    },
    {
        rx: /\b(barbarians?|berserkers?|warriors?|gladiators?)\b/,
        shoes: 'boots',
        items: [{ type: 'battleaxe', color: '#c8d0dc', size: 'medium', position: 'right_hand' }],
    },
    {
        rx: /\b(rangers?|archers?|hunters?|scouts?)\b/,
        outfit: 'tunic', shoes: 'boots',
        colors: { shirt: '#3e6a38', pants: '#4b4238' },
    },
    {
        rx: /\b(scholars?|librarians?|professors?|scribes?)\b/,
        items: [{ type: 'book', color: '#8c3228', size: 'medium', position: 'left_hand' }, { type: 'glasses', color: '#24242c', size: 'medium' }],
    },
    {
        // A demon / devil / tiefling (not just "demon wings" / "demon tail") gets horns and a spade tail
        rx: wordRx(['demons?', 'devils?', 'tieflings?', 'imps?'], String.raw`(?![\s-]+(?:wings?|tails?))`),
        items: [{ type: 'horns', color: '#2a2024', size: 'medium' }, { type: 'tail', style: 'demon', color: '#7a1c28', size: 'large' }],
    },
];

const _OUTFIT_WORDS = wordRx(['open_jacket', 'jacket', 'coat', 'trenchcoat', 'overcoat', 'armou?r', 'plate', 'hoodie', 'tunic', 'robes?', 'dress', 'suspenders?', 'casual', 't-?shirt', 'tee']);
const _SHOE_WORDS = /\b(hooves|hoof|hoofed|cloven|paws?|sneakers?|boots?|barefoot)\b/;

function _hasType(out, type) {
    return out.accessories.some(a => accessoryType(a).toLowerCase() === type);
}

function _applyRoleItems(out, role, text, noteAdded) {
    for (const item of role.items ?? []) {
        if (_hasType(out, item.type) && noteAdded?.has(out.accessories.find(a => accessoryType(a).toLowerCase() === item.type))) continue;
        if (item.type === 'belt' && /\bno_belts?\b|\bbeltless\b/.test(text)) continue;
        if (item.type === 'tail' && /\bno_tails?\b/.test(text)) continue;
        // Keep a held prop the notes already placed in the same hand
        const handTaken = item.position && out.accessories.some(a => typeof a === 'object' && a?.position === item.position && noteAdded?.has(a));
        if (handTaken) continue;
        const color = item.type === 'tail' ? demonTailColor(out.colors.skin, item.color) : item.color;
        ensureAccessory(out, { ...item, color }, noteAdded);
    }
}

/**
 * Apply role presets found in the notes. Must run AFTER species and BEFORE
 * colour words, so "purple witch hat" / "red robe" still recolour the result.
 * @returns {boolean} true when any role matched
 */
export function applyRoleNotes(out, text, noteAdded) {
    const explicitOutfit = _OUTFIT_WORDS.test(text);
    const explicitShoes = _SHOE_WORDS.test(text);
    let matched = false;
    for (const role of _ROLES) {
        if (!role.rx.test(text)) continue;
        matched = true;
        if (role.outfit && !explicitOutfit) out.colors.outfit_style = role.outfit;
        if (role.outfit === 'armor' && !out.colors.armor) out.colors.armor = '#8c96a4';
        if (role.shoes && !explicitShoes && out.colors.shoes_style !== 'paws') {
            out.colors.shoes_style = role.shoes;
            out.colors.shoes = '#3a2418';
        }
        Object.assign(out.colors, role.colors ?? {});
        if (role.beardless) out.colors.facial_hair = '';
        _applyRoleItems(out, role, text, noteAdded);
    }
    return matched;
}
