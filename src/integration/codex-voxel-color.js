/**
 * @module codex-voxel-color
 * Colour math for the voxel renderer: linear-light lighten/darken/mix of hex
 * colours (chroma-preserving) and the shared hair-tone helper.
 */

import { THREE } from './codex-voxel-runtime.js';

// Hair tone used for painted hairlines, brows and the head-top face
export function hairColor(c) { return darken(c.hair || '#6b4423', 0.04); }

function _hexToLinRgb(hex) {
    if (THREE && (typeof hex !== 'string' || !hex.startsWith('#'))) {
        const c = new THREE.Color(hex);
        return [c.r, c.g, c.b];
    }
    let h = String(hex || '#808080').trim().replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    else if (h.length === 8) h = h.slice(0, 6);
    const n = parseInt(h, 16);
    if (Number.isNaN(n)) return [0.5, 0.5, 0.5];
    const s2l = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return [s2l(((n >> 16) & 255) / 255), s2l(((n >> 8) & 255) / 255), s2l((n & 255) / 255)];
}

function _linRgbToHex(r, g, b) {
    const clamp = v => Math.max(0, Math.min(1, v));
    const l2s = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * (v ** (1 / 2.4)) - 0.055);
    const toByte = v => Math.round(l2s(clamp(v)) * 255).toString(16).padStart(2, '0');
    return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

export function lighten(hex, amt) {
    if (amt < 0) return darken(hex, -amt);
    const [r, g, b] = _hexToLinRgb(hex);
    const [wr, wg, wb] = _hexToLinRgb('#fff6ea');
    const k = Math.min(0.85, Math.max(0, amt) * 1.1);
    const maxCh = Math.max(r, g, b);
    // Preserve chroma on dark tones (e.g. browns) via multiplicative lift;
    // gently blend toward warm highlight #fff6ea without creating neutral grey spots.
    const lift = maxCh > 0.004 ? Math.min(2.2, 1 + k * 2.1) : 1;
    const lr = Math.min(1, r * lift);
    const lg = Math.min(1, g * lift);
    const lb = Math.min(1, b * lift);
    const tWarm = k * (0.28 + 0.72 * maxCh);
    return _linRgbToHex(
        lr + (wr - lr) * tWarm,
        lg + (wg - lg) * tWarm,
        lb + (wb - lb) * tWarm,
    );
}

export function darken(hex, amt) {
    if (amt < 0) return lighten(hex, -amt);
    const [r, g, b] = _hexToLinRgb(hex);
    const k = Math.min(0.75, Math.max(0, amt) * 1.85);
    const scale = 1 - k;
    return _linRgbToHex(Math.max(0, r * scale), Math.max(0, g * scale), Math.max(0, b * scale));
}

// Blend two colours: t=0 → a, t=1 → b
export function mixColor(a, b, t) {
    const [r1, g1, b1] = _hexToLinRgb(a);
    const [r2, g2, b2] = _hexToLinRgb(b);
    const k = Math.max(0, Math.min(1, t));
    return _linRgbToHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
}
