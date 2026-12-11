/**
 * @module codex-voxel-notes-accessories
 * Notes keywords for accessories and appendages: belt / no belt, worn items,
 * held props, wings (angel/demon/fairy/valkyrie), tails, ears (elf/orc/...)
 * and tusk/mane/mask/muzzle flags. ensureAccessory() de-duplicates slots.
 */

import { accessoryType } from './codex-voxel-spec-utils.js';

function _wingSlot(acc) {
    if (typeof acc !== 'object' || acc === null) return 'back';
    const st = String(acc.style ?? '').toLowerCase();
    return (st.includes('valkyrie') || acc.position === 'head_top') ? 'head_top' : 'back';
}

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

function _applyTailStyleNotes(out, text, noteAdded) {
    /** @type {Array<[RegExp, string, string, string]>} */
    const tailRules = [
        [/\b(ringed|striped|raccoon)\s+tail\b/, 'ringed', out.colors.skin || '#747c88', 'large'],
        [/\b(lion|tufted)\s+tail\b/,            'lion',   out.colors.skin || '#df9b3c', 'large'],
        [/\b(demon|devil|spade|imp)\s+tail\b/,   'demon',  out.colors.accent || '#8a1c28', 'large'],
        [/\b(bob|short|deer|bunny)\s+tail\b/,    'bob',    out.colors.skin, 'small'],
        [/\b(fluffy|bushy|fox|wolf)\s+tail\b/,   'fluffy', out.colors.hair || out.colors.skin, 'large'],
    ];
    for (const [rx, style, color, size] of tailRules) {
        if (rx.test(text)) {
            ensureAccessory(out, { type: 'tail', style, color, size }, noteAdded);
            return;
        }
    }
}

function _applyComposableAppendageNotes(out, text, noteAdded) {
    /** @type {Array<[RegExp, string]>} */
    const earMap = [
        [/\b(elf|elven)\s+ears?\b/, 'elf'],
        [/\borc\s+ears?\b/, 'orc'],
        [/\blion\s+ears?\b/, 'lion'],
        [/\braccoon\s+ears?\b/, 'raccoon'],
        [/\b(cat|feline|fox|wolf)\s+ears?\b/, 'cat'],
        [/\bhuman\s+ears?\b/, 'human'],
    ];
    for (const [rx, kind] of earMap) {
        if (rx.test(text)) { out.ears = kind; break; }
    }
    /** @type {Array<[string, RegExp, RegExp]>} */
    const flagRules = [
        ['tusks',       /\b(no\s+tusks?|without\s+tusks?)\b/, /\btusks?\b/],
        ['mane',        /\b(no\s+mane|without\s+mane)\b/,   /\bmane\b/],
        ['bandit_mask', /\b(no\s+mask|without\s+mask)\b/,   /\b(bandit\s+mask|eye\s+mask)\b/],
        ['muzzle',      /\b(no\s+muzzle|no\s+snout|human\s+face)\b/, /\b(muzzle|snout)\b/],
    ];
    for (const [prop, offRx, onRx] of flagRules) {
        if (offRx.test(text)) out[prop] = false;
        else if (onRx.test(text)) out[prop] = true;
    }
    _applyTailStyleNotes(out, text, noteAdded);
}

export function applyAccessoryNotes(out, text, noteAdded) {
    const noBelt = /\b(no\s+belt|without\s+(?:a\s+)?belt|beltless)\b/.test(text);
    if (noBelt) {
        out.accessories = out.accessories.filter(a => accessoryType(a).toLowerCase() !== 'belt');
    }

    /** @type {Array<{ rx: RegExp, item: Record<string, any> }>} */
    const simpleAcc = [
        { rx: /\b(glasses|spectacles)\b/, item: { type: 'glasses', color: '#24242c', size: 'medium' } },
        { rx: /\b(scarf)\b/, item: { type: 'scarf', color: out.colors.accent || '#c84028', size: 'medium' } },
        { rx: /\b(hat)\b/, item: { type: 'hat', color: out.colors.hair, size: 'medium' } },
        { rx: /\b(crown|tiara)\b/, item: { type: 'crown', color: '#f0c040', size: 'medium' } },
        { rx: /\b(halo)\b/, item: { type: 'halo', color: '#ffe470', size: 'medium' } },
        { rx: /\b(antlers?)\b/, item: { type: 'antlers', color: '#c8a66e', size: 'large' } },
        { rx: /\b(horns?)\b/, item: { type: 'horns', color: '#d8ccb8', size: 'medium' } },
        { rx: /\b(cape|cloak)\b/, item: { type: 'cape', color: out.colors.accent || '#b82838', size: 'medium' } },
        { rx: /\b(necklace|amulet|pendant)\b/, item: { type: 'necklace', color: out.colors.accent || '#f0c040', size: 'medium' } },
        { rx: /\b(gloves?|gauntlets?)\b/, item: { type: 'gloves', color: out.colors.shoes || '#3e2412', size: 'medium' } },
        { rx: /\b(shoulder_pad|pauldrons?)\b/, item: { type: 'shoulder_pad', color: out.colors.armor || out.colors.accent || '#7b8598', size: 'medium' } },
        { rx: /\b(sword|blade|katana|greatsword)\b/, item: { type: 'sword', color: out.colors.accent || '#5cc8ff', size: 'medium', position: 'right_hand' } },
        { rx: /\b(dagger|knife)\b/, item: { type: 'dagger', color: out.colors.accent || '#38d8c8', size: 'medium', position: 'right_hand' } },
        { rx: /\b(woodaxe|battleaxe|hatchet|axe)\b/, item: { type: 'battleaxe', color: out.colors.accent || '#d8a438', size: 'medium', position: 'right_hand' } },
        { rx: /\b(staff|wand|rod|scepter)\b/, item: { type: 'staff', color: out.colors.accent || '#5cc8ff', size: 'medium', position: 'right_hand' } },
        { rx: /\b(shield|buckler)\b/, item: { type: 'shield', color: out.colors.accent || '#3c68b8', size: 'medium', position: 'left_hand' } },
        { rx: /\b(book|tome|grimoire|codex)\b/, item: { type: 'book', color: out.colors.accent || '#8c3228', size: 'medium', position: 'left_hand' } },
        { rx: /\b(lantern|lamp)\b/, item: { type: 'lantern', color: '#e89828', size: 'medium', position: 'left_hand' } },
    ];
    for (const { rx, item } of simpleAcc) {
        if (rx.test(text)) ensureAccessory(out, item, noteAdded);
    }
    if (!noBelt && /\bbelt\b/.test(text)) {
        ensureAccessory(out, { type: 'belt', color: '#4a2a10', size: 'medium' }, noteAdded);
    }
    if (/\btail\b/.test(text) && !out.accessories.some(a => accessoryType(a).toLowerCase() === 'tail')) {
        ensureAccessory(out, { type: 'tail', color: out.colors.hair, size: 'medium' }, noteAdded);
    }
    _applyComposableAppendageNotes(out, text, noteAdded);

    if (/\b(valkyrie)\b/.test(text)) {
        ensureAccessory(out, { type: 'wings', style: 'valkyrie', color: '#f5d268', size: 'medium', position: 'head_top' }, noteAdded);
    }
    if (/\b(demon|bat)\b/.test(text) && /\bwings?\b/.test(text)) {
        ensureAccessory(out, { type: 'wings', style: 'demon', color: '#7a1c30', size: 'large' }, noteAdded);
    } else if (/\b(fairy|fae|pixie)\b/.test(text)) {
        ensureAccessory(out, { type: 'wings', style: 'fairy', color: '#7ce8ff', size: 'medium' }, noteAdded);
    } else if (/\b(angel|wings?)\b/.test(text)) {
        ensureAccessory(out, { type: 'wings', style: 'angel', color: '#faf4e6', size: 'large' }, noteAdded);
    }
}
