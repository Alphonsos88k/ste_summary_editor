/**
 * @module codex-voxel-notes-colors
 * Notes colour words: colour-name dictionary, dark/light modifiers, hex codes,
 * and "<colour> <slot>" assignment to skin/hair/eye/clothing/hood and to tail,
 * wing and horn accessories.
 */

import { darken, lighten, mixColor } from './codex-voxel-color.js';
import { ensureAccessory } from './codex-voxel-notes-accessories.js';
import { accessoryType } from './codex-voxel-spec-utils.js';

const _NOTE_COLORS = {
    red: '#c83434', crimson: '#b82234', scarlet: '#d82c24', ruby: '#a82038',
    maroon: '#6e1e26', burgundy: '#681c2c', coral: '#e46c5c', salmon: '#e67e6e',
    orange: '#e07428', amber: '#d89024', tangerine: '#e87c24', rust: '#a84420',
    terracotta: '#b85a3a', copper: '#b86834', ginger: '#c85828', auburn: '#8a3820',
    yellow: '#e6c838', gold: '#e0b038', golden: '#e0b038', blonde: '#e6c058',
    blond: '#e6c058', lemon: '#ead848', canary: '#edd438', mustard: '#c89a28',
    ochre: '#be8428', straw: '#d8be6a', cream: '#f0e6cc', ivory: '#f4eedc',
    green: '#388848', emerald: '#2ca05c', forest: '#2a6434', olive: '#6a7834',
    lime: '#6cc038', mint: '#66d098', sage: '#789872', moss: '#4a6838',
    jade: '#309872', teal: '#2a8a88', turquoise: '#30b4b0', cyan: '#30b8d8',
    aqua: '#44d0e0', blue: '#3a6ec8', azure: '#3488dc', cobalt: '#2c58b8',
    sapphire: '#284ca8', royal: '#3458b8', sky: '#68b0e8', navy: '#263e78',
    indigo: '#403488', cerulean: '#3680c0', ice: '#a4d8f0', steel: '#687c94',
    purple: '#7c48b8', violet: '#8c52cc', lavender: '#a884d8', lilac: '#bc96dc',
    plum: '#6c3468', magenta: '#c83c94', pink: '#e06894', rose: '#d4587c',
    fuchsia: '#d838a8', white: '#f2f0ea', snow: '#eef2f6', silver: '#a8b4c4',
    ash: '#989ca4', grey: '#7a828c', gray: '#7a828c', slate: '#545e6c',
    charcoal: '#343840', black: '#24242c', ebony: '#282220', obsidian: '#1e1c24',
    brown: '#6c4222', chestnut: '#783c1c', mahogany: '#602818', chocolate: '#54321c',
    cocoa: '#68442c', hazel: '#8c6238', umber: '#5c3c22', tan: '#c89868',
    beige: '#d8c09c', khaki: '#b4a270', sand: '#d6be88', taupe: '#8c7e70',
    bronze: '#9c6834', pale: '#f4d4ba', fair: '#f2c8a4', peach: '#f0b88c',
};

function _resolveNoteColor(mod, word) {
    if (word.startsWith('#')) {
        const h = word.slice(1);
        if (h.length === 3) return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`;
        if (h.length === 6) return `#${h}`;
        return null;
    }
    const base = _NOTE_COLORS[word];
    if (!base) return null;
    if (mod === 'dark' || mod === 'deep') return darken(base, 0.22);
    if (mod === 'light' || mod === 'bright' || mod === 'pale') return lighten(base, 0.22);
    return base;
}

const _COLOR_SLOT_MAP = {
    skin: 'skin', fur: 'skin', scale: 'skin', scales: 'skin',
    hair: 'hair', mane: 'hair', beard: 'hair',
    eye: 'eye', eyes: 'eye',
    shirt: 'shirt', hoodie: 'shirt', tunic: 'shirt',
    jacket: 'jacket', coat: 'jacket',
    armor: 'armor', armour: 'armor',
    pants: 'pants', trousers: 'pants',
    shoes: 'shoes', shoe: 'shoes', boots: 'shoes', boot: 'shoes',
    sneakers: 'shoes', sneaker: 'shoes', hooves: 'shoes', hoof: 'shoes',
    paws: 'shoes', paw: 'shoes',
    hood: 'hood', cowl: 'hood',
    cape: 'accent', cloak: 'accent', scarf: 'accent',
};

const _ACC_COLOR_SLOT_MAP = {
    tail: 'tail',
    wing: 'wings', wings: 'wings',
    horn: 'horns', horns: 'horns',
};

const _COLOR_MODIFIERS = new Set(['dark', 'deep', 'light', 'bright', 'pale']);

function _applySlotColor(out, rawSlot, hex, noteAdded) {
    const accType = _ACC_COLOR_SLOT_MAP[rawSlot];
    if (accType) {
        const hit = out.accessories.find(a => accessoryType(a).toLowerCase() === accType);
        if (hit && typeof hit === 'object') hit.color = hex;
        else ensureAccessory(out, { type: accType, color: hex, size: 'medium' }, noteAdded);
        return;
    }
    const key = _COLOR_SLOT_MAP[rawSlot];
    if (!key) return;
    if (key === 'hood') {
        out.colors.hood = hex;
        return;
    }
    out.colors[key] = hex;
    if (key === 'skin' && out.zones?.face_mask) {
        out.zones.face_mask = mixColor(hex, '#ffffff', 0.16);
    }
}

function _extractColorMod(tokens, idx) {
    if (idx < 2) return '';
    return _COLOR_MODIFIERS.has(tokens[idx - 2]) ? tokens[idx - 2] : '';
}

function _applyTokenColorAt(out, tokens, i, noteAdded) {
    const tok = tokens[i];
    if (tok === 'hooded') {
        const hex = _resolveNoteColor(_extractColorMod(tokens, i), tokens[i - 1]);
        if (hex) out.colors.hood = hex;
        return;
    }
    if (!_COLOR_SLOT_MAP[tok] && !_ACC_COLOR_SLOT_MAP[tok]) return;
    const hex = _resolveNoteColor(_extractColorMod(tokens, i), tokens[i - 1]);
    if (hex) _applySlotColor(out, tok, hex, noteAdded);
}

export function applyColorWordNotes(out, text, noteAdded) {
    const tokens = text.match(/#[0-9a-f]{3,6}|[a-z0-9]+/g) ?? [];
    for (let i = 1; i < tokens.length; i++) {
        _applyTokenColorAt(out, tokens, i, noteAdded);
    }
}
