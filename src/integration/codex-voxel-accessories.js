/**
 * @module codex-voxel-accessories
 * Accessory dispatcher: per-tier accessory limits/filters, routing to wings,
 * belt, held props, wearables and appendages; plus tattoos and free-form
 * custom parts.
 */

import { addAntlers, addHorns, addTail } from './codex-voxel-appendages.js';
import { addBeltWithBuckle } from './codex-voxel-belt.js';
import { box, makeVoxelCtx, rotBox } from './codex-voxel-materials.js';
import { addVoxelProp } from './codex-voxel-props.js';
import { rig } from './codex-voxel-runtime.js';
import { accessoryColor, accessoryScale, accessoryType } from './codex-voxel-spec-utils.js';
import { addArmorChest, addCape, addCrown, addGlasses, addGloves, addHalo, addHat, addNecklace, addScarf, addShoulderPad, addWitchHat } from './codex-voxel-wearables.js';
import { addVoxelWings } from './codex-voxel-wings.js';

// ─── Accessory sets ───────────────────────────────────────────────────────

const _SIMPLE_ACCESSORIES = new Set([
    'hat', 'witch_hat', 'belt', 'cape', 'scarf', 'glasses', 'horns', 'antlers', 'tail', 'wings', 'necklace',
]);
const _HEAD_ACCESSORIES = new Set(['hat', 'witch_hat', 'crown', 'halo', 'glasses', 'horns', 'antlers']);
const _PROP_ACCESSORIES = new Set([
    'sword', 'blade', 'katana', 'greatsword', 'dagger', 'knife',
    'axe', 'woodaxe', 'hatchet', 'battleaxe',
    'staff', 'wand', 'scepter', 'rod', 'shield', 'buckler',
    'book', 'tome', 'grimoire', 'codex', 'lantern', 'lamp',
]);

const _ACC_LIMITS = { minimum: 2, medium: 4, high: 6 };

export function applyTierAccessories(g, headGroup, active, c, tier) {
    const rawAccs = active.accessories ?? [];
    const list    = [...rawAccs];
    if (active.tail && !list.some(a => accessoryType(a).toLowerCase() === 'tail')) {
        const tObj = typeof active.tail === 'object' ? { type: 'tail', ...active.tail } : { type: 'tail', style: active.tail, color: c.hair, size: 'large' };
        list.push(tObj);
    }
    const limit    = _ACC_LIMITS[tier] ?? 2;
    const filtered = _dropPlainHatUnderWitchHat(list)
        .slice(0, limit)
        .filter(a => tier !== 'minimum' || _SIMPLE_ACCESSORIES.has(accessoryType(a)));
    const ctxFit   = _wingFit(active, c);
    filtered.forEach(a => _renderAccessory(g, headGroup, a, c, tier, ctxFit));
}

export function applyTierTattoosAndCustom(g, active, bodyScale, tier) {
    if (tier === 'minimum') return;
    const medLocs = new Set(['chest', 'left_arm', 'right_arm', 'back']);
    const tattoos = tier === 'high'
        ? (active.tattoos ?? [])
        : (active.tattoos ?? []).filter(t => medLocs.has(t.location)).slice(0, 2);
    _addTattoos(g, tattoos, bodyScale.bx, bodyScale.bz);
    _renderCustomParts(g, active.custom_parts, tier === 'high' ? 24 : 12);
}

function _renderCustomParts(g, parts = [], limit = 24) {
    const rad = deg => (Number(deg) || 0) * Math.PI / 180;
    parts.slice(0, limit).forEach(p => {
        const rot = (p.rx || p.ry || p.rz) ? [rad(p.rx), rad(p.ry), rad(p.rz)] : undefined;
        g.add(rotBox(box(p.w, p.h, p.d, p.color, p.x, p.y, p.z), rot));
    });
}

// ─── Accessory dispatcher ─────────────────────────────────────────────────

/** True for a witch hat: `witch_hat` type or a `hat` styled `witch`. */
function _isWitchHat(a) {
    const type = accessoryType(a).toLowerCase();
    if (type === 'witch_hat') return true;
    const style = typeof a === 'object' && a !== null ? String(a.style ?? '').toLowerCase() : '';
    return type === 'hat' && style.includes('witch');
}

/** A witch hat replaces the plain box hat: never draw both on one head. */
function _dropPlainHatUnderWitchHat(list) {
    if (!list.some(_isWitchHat)) return list;
    return list.filter(a => _isWitchHat(a) || accessoryType(a).toLowerCase() !== 'hat');
}

/**
 * What wings must clear on the back: torso shell, cape, hood capelet and long
 * hair. Wings only ever come from an explicit wings accessory.
 */
function _wingFit(active, c) {
    const accs  = (active.accessories ?? []).map(a => accessoryType(a).toLowerCase());
    const style = String(c.hair_style ?? '').toLowerCase();
    return {
        cape:     accs.includes('cape'),
        hooded:   style === 'hooded',
        longHair: ['long', 'flowing', 'braids', 'ponytail', 'curly', 'wavy'].includes(style),
        hat:      (active.accessories ?? []).some(_isWitchHat),
    };
}

function _renderWingsAccessory(g, headGroup, acc, c, tier, fit) {
    const pos   = typeof acc === 'object' && acc !== null ? (acc.position ?? '') : '';
    const style = typeof acc === 'object' && acc !== null ? (acc.style ?? '').toLowerCase() : '';
    const host  = (style.includes('valkyrie') || pos === 'head_top') ? headGroup : g;
    const ctx   = { ...makeVoxelCtx(), bodyScale: rig.bodyScale, wingFit: fit };
    const wp    = addVoxelWings(host, acc, c, tier, ctx);
    if (wp) {
        rig.limbs.wingL = wp.wingL;
        rig.limbs.wingR = wp.wingR;
    }
}

function _renderAccessory(g, headGroup, acc, c, tier, fit) {
    const type   = _isWitchHat(acc) ? 'witch_hat' : accessoryType(acc).toLowerCase();
    const color  = accessoryColor(acc, c.accent);
    const sc     = accessoryScale(acc);
    const pos    = typeof acc === 'string' ? '' : (acc.position ?? '');
    const style  = typeof acc === 'string' ? '' : (acc.style ?? '');
    const target = _HEAD_ACCESSORIES.has(type) ? headGroup : g;

    if (type === 'wings') { _renderWingsAccessory(g, headGroup, acc, c, tier, fit); return; }
    if (type === 'witch_hat') { addWitchHat(headGroup, typeof acc === 'object' ? acc?.color : '', sc, c, tier); return; }
    if (type === 'belt')  { addBeltWithBuckle(g, color, rig.bodyScale, makeVoxelCtx()); return; }
    if (_PROP_ACCESSORIES.has(type)) {
        if (tier !== 'minimum') addVoxelProp(rig.limbs, acc, c, makeVoxelCtx());
        return;
    }

    _renderStandardAccessory(target, { type, color, sc, pos, style, c, tier });
}

function _renderStandardAccessory(target, opt) {
    const { type, color, sc, pos, style, c, tier } = opt;
    switch (type) {
        case 'hat':          addHat(target, c, sc);                                     break;
        case 'crown':        addCrown(target, color, sc);                               break;
        case 'halo':         addHalo(target, color, sc);                                break;
        case 'glasses':      addGlasses(target, color);                                 break;
        case 'scarf':        addScarf(target, color, sc);                               break;
        case 'cape':         addCape(target, color, sc);                                break;
        case 'horns':        addHorns(target, color, sc);                               break;
        case 'antlers':      addAntlers(target, color, sc);                             break;
        case 'necklace':     addNecklace(target, color);                                break;
        case 'tail':         addTail(target, color || c.hair, sc, style, c.species);    break;
        case 'shoulder_pad': addShoulderPad(color, sc, pos);                            break;
        case 'armor_chest':  if (tier !== 'minimum' && !rig.bodyScale.hasShell) addArmorChest(target, color, sc); break;
        case 'gloves':       if (tier === 'medium')  addGloves(color, pos);             break;
    }
}

// ─── Tattoos ─────────────────────────────────────────────────────────────

function _addTattoos(group, tattoos, bx, bz) {
    const szMap = { small: 0.22, medium: 0.38, large: 0.58 };
    tattoos.forEach(t => _placeTattoo(group, t.location, t.color ?? '#cc2222', szMap[t.size] ?? 0.38, bx, bz));
}

function _placeTattoo(group, loc, color, sz, bx, bz) {
    const th = 0.05;
    const armX = (rig.bodyScale.armW ?? 0.5) * 0.5 + 0.02;
    const legX = (rig.bodyScale.legW ?? 0.44) * 0.5 + 0.02;
    switch (loc) {
        case 'chest':      group.add(box(sz, sz, th, color, 0, 1.55, bz * 0.5 + 0.04));  break;
        case 'left_arm':   (rig.limbs.armL ?? group).add(box(th, sz, sz, color, -armX, -0.5, 0)); break;
        case 'right_arm':  (rig.limbs.armR ?? group).add(box(th, sz, sz, color,  armX, -0.5, 0)); break;
        case 'back':       group.add(box(sz, sz, th, color, 0, 1.55, -(bz * 0.5 + 0.04))); break;
        case 'left_leg':   (rig.limbs.legL ?? group).add(box(th, sz * 0.85, sz * 0.6, color, -legX, -0.5, 0.02)); break;
        case 'right_leg':  (rig.limbs.legR ?? group).add(box(th, sz * 0.85, sz * 0.6, color,  legX, -0.5, 0.02)); break;
        case 'neck':       group.add(box(sz * 0.55, sz * 0.4, th, color, 0, 2.12, bz * 0.5 + 0.03)); break;
        case 'face':       (rig.limbs.headGroup ?? group).add(box(sz * 0.5, sz * 0.4, th, color, sz * 0.2, 2.68, 0.51)); break;
        case 'lower_back': group.add(box(sz, sz * 0.5, th, color, 0, 0.9, -(bz * 0.5 + 0.04))); break;
    }
}
