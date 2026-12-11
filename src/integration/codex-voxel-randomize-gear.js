/**
 * @module codex-voxel-randomize-gear
 * Random gear for randomizeSpec(): re-rolled held props (right-hand weapon /
 * staff, left-hand lantern / shield / book) and occasional wings whose type
 * and colour fit the character's palette.
 */

import { darken, lighten, mixColor } from './codex-voxel-color.js';
import { accessoryType } from './codex-voxel-spec-utils.js';

const _RIGHT_PROPS = ['sword', 'dagger', 'staff', 'battleaxe', '', ''];
const _LEFT_PROPS = ['lantern', 'shield', 'book', '', '', ''];
const _HELD = new Set([..._RIGHT_PROPS, ..._LEFT_PROPS].filter(Boolean));

/** Overall random wing rate ≈ 15 % (winged archetypes ≈ 55 %), avg ≈ 20 %. */
const _WING_CHANCE = 0.15;
const _WINGED_ARCHETYPE_CHANCE = 0.55;
const _WING_STYLES = ['angel', 'angel', 'demon', 'bat', 'fairy', 'fairy', 'valkyrie'];

function _pick(list, rnd) { return list[Math.floor(rnd() * list.length)]; }

function _isType(a, types) { return types.has(accessoryType(a).toLowerCase()); }

/** 55 %: keep the archetype's props; otherwise roll new right/left hand items. */
export function randomizeHeldProps(out, rnd) {
    if (rnd() < 0.45) return;
    out.accessories = out.accessories.filter(a => !_isType(a, _HELD));
    const accent = out.colors.accent || '#5cc8ff';
    const right = _pick(_RIGHT_PROPS, rnd);
    const left = _pick(_LEFT_PROPS, rnd);
    if (right) out.accessories.push({ type: right, color: accent, size: 'medium', position: 'right_hand' });
    if (left) {
        const color = left === 'lantern' ? '#e89828' : mixColor(accent, out.colors.shirt || accent, 0.35);
        out.accessories.push({ type: left, color, size: 'medium', position: 'left_hand' });
    }
}

function _wingColor(style, colors, rnd) {
    const accent = colors.accent || '#f0c040';
    if (style === 'angel') return rnd() < 0.6 ? '#faf4e6' : lighten(accent, 0.45);
    if (style === 'demon') return rnd() < 0.5 ? darken(accent, 0.3) : _pick(['#7a1c30', '#4a1c4a', '#5a1a1a'], rnd);
    if (style === 'bat') return _pick(['#3a2a34', '#2a2430', darken(colors.hair || '#3a2a34', 0.1)], rnd);
    if (style === 'fairy') return lighten(accent, 0.3);
    return rnd() < 0.5 ? '#f5d268' : '#f2f0ea';
}

/**
 * Strip archetype wings, then add one wings accessory occasionally with a
 * varied type (angel / demon / bat / fairy / valkyrie) and palette colour.
 * @param {Record<string, any>} out
 * @param {() => number} rnd
 * @param {{ winged?: boolean }} [opts] winged: archetype is a winged concept
 */
export function randomizeWings(out, rnd, opts = {}) {
    out.accessories = out.accessories.filter(a => accessoryType(a).toLowerCase() !== 'wings');
    const chance = opts.winged ? _WINGED_ARCHETYPE_CHANCE : _WING_CHANCE;
    if (rnd() >= chance) return;
    const style = _pick(_WING_STYLES, rnd);
    const wing = { type: 'wings', style, color: _wingColor(style, out.colors, rnd), size: style === 'fairy' ? 'medium' : 'large' };
    if (style === 'valkyrie') Object.assign(wing, { size: 'medium', position: 'head_top' });
    out.accessories.push(wing);
}
