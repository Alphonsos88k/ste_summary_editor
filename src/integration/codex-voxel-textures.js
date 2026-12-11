/**
 * @module codex-voxel-textures
 * Cached canvas textures for the voxel renderer: toon gradient ramp, bevel
 * edge texture, flat skin/limb textures with painted bands, and cloth-shaded
 * shirt textures with pixel patterns (plaid / stripes / checker).
 */

import { darken, lighten } from './codex-voxel-color.js';
import { THREE } from './codex-voxel-runtime.js';
import { seededRnd } from './codex-voxel-spec-utils.js';

let _toonGrad      = null;

// Smooth 32-stop S-curve warm cel gradient with crisp rim-highlight top stop
export function toonGradient() {
    if (_toonGrad) return _toonGrad;
    const data = new Uint8Array([
        104, 107, 111, 116, 122, 129, 137, 146,
        155, 164, 173, 182, 190, 198, 205, 212,
        218, 224, 229, 234, 238, 241, 244, 246,
        248, 250, 251, 252, 253, 254, 255, 255,
    ]);
    _toonGrad = new THREE.DataTexture(data, 32, 1, THREE.RedFormat);
    _toonGrad.minFilter = THREE.LinearFilter;
    _toonGrad.magFilter = THREE.LinearFilter;
    _toonGrad.generateMipmaps = false;
    _toonGrad.wrapS = THREE.ClampToEdgeWrapping;
    _toonGrad.wrapT = THREE.ClampToEdgeWrapping;
    _toonGrad.needsUpdate = true;
    return _toonGrad;
}

// Soft 64x64 painterly gradient (+4% warm top highlight -> -6% bottom AO + #efefef 1px outer bevel rim)
export function edgeTex() {
    const key = '__edge_bevel__';
    if (texCache.has(key)) return texCache.get(key);
    const size = 64;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0,   '#ffffff');
    grad.addColorStop(0.42, '#fcfbfa');
    grad.addColorStop(1,   '#f0efec');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#efefef';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
    const tex = new THREE.CanvasTexture(cv);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, tex);
    return tex;
}

// Soft radial falloff (white centre → transparent edge) for emissive halos
export function radialGlowTex() {
    const key = '__radial_glow__';
    if (texCache.has(key)) return texCache.get(key);
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0,    'rgba(255,255,255,0.9)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    g.addColorStop(0.6,  'rgba(255,255,255,0.12)');
    g.addColorStop(1,    'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, tex);
    return tex;
}

// Vertical studio-backdrop gradient (top → horizon → floor) for scene.background
export function backdropGradientTex(top, mid, bottom) {
    const key = `__bg__|${top}|${mid}|${bottom}`;
    if (texCache.has(key)) return texCache.get(key);
    const cv = document.createElement('canvas');
    cv.width = 4;
    cv.height = 256;
    const ctx = cv.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0,    top);
    g.addColorStop(0.58, mid);
    g.addColorStop(1,    bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
    const tex = new THREE.CanvasTexture(cv);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, tex);
    return tex;
}

// Free every cached canvas texture and the shared toon gradient
export function disposeTextureCaches() {
    for (const entry of texCache.values()) {
        // Entries are textures or { map, glow } texture pairs (face)
        if (entry?.isTexture) entry.dispose();
        else Object.values(entry ?? {}).forEach(t => t?.dispose?.());
    }
    texCache.clear();
    _toonGrad?.dispose?.();
    _toonGrad = null;
}

// ─── Pixel-texture system ("fake voxel") ──────────────────────────────────
// Surface detail is PAINTED onto box faces as pixel art (the Minecraft-skin
// technique) instead of built from micro-boxes. One box + a 16px noise
// texture reads as many voxels; faces/patterns/cuffs are pixels, not meshes.

export const texCache = new Map();

export function pixelNoiseCanvas(base, size, seedKey, opts = {}) {
    const { patch = 2, amp = 0.028, coverage = 0.24 } = opts;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    // Soft patchwork shading — sparse 2px patches at ~3% tone shift, like the
    // reference renders. NOT per-pixel salt-and-pepper (reads as sand).
    const rnd = seededRnd(`${base}|${seedKey}`);
    for (let px = 0; px < size; px += patch) {
        for (let py = 0; py < size; py += patch) {
            const r = rnd();
            if (r < 1 - coverage) continue;
            ctx.fillStyle = r > 1 - coverage / 2 ? lighten(base, amp) : darken(base, amp);
            ctx.fillRect(px, py, patch, patch);
        }
    }
    return { cv, ctx };
}

export function canvasToTexture(cv) {
    const tex = new THREE.CanvasTexture(cv);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

// Flat base + optional horizontal bands [{from,to,color}] in 0..1 of height
// from the top (cuffs, hems, collars are painted bands, not shells).
// SKIN IS ALWAYS FLAT — no grain. Pass noiseOpts only for clothing, and only
// as large soft blocks (see CLOTH_NOISE).
export function skinTexture(base, bands, seedKey, noiseOpts) {
    const key = `skin|${base}|${JSON.stringify(bands ?? [])}|${seedKey ?? ''}`;
    if (texCache.has(key)) return texCache.get(key);
    const size = 16;
    const { cv, ctx } = pixelNoiseCanvas(base, size, key, noiseOpts ?? { coverage: 0 });
    (bands ?? []).forEach(b => {
        const y0 = Math.round(b.from * size), y1 = Math.round(b.to * size);
        ctx.fillStyle = b.color;
        ctx.fillRect(0, y0, size, y1 - y0);
    });
    const tex = canvasToTexture(cv);
    texCache.set(key, tex);
    return tex;
}

// Flat clean cloth base (patterns like plaid/stripes/checker still paint crisp pixels)
export const CLOTH_NOISE = { patch: 8, amp: 0, coverage: 0 };

// Shirt texture: noise + painted collar/hem bands + optional plaid/stripes/
// checker pattern — patterns are pixels now, so they work at EVERY tier and
// can never clip or z-fight
function _paintShirtPattern(ctx, size, c) {
    const pat = (c.shirt_pattern ?? '').toLowerCase();
    if (!pat || pat === 'none') return;
    const pc  = c.pattern_color || lighten(c.shirt, 0.25);
    const pcD = darken(pc, 0.12);
    if (pat === 'checker') {
        const cell = size / 4;
        for (let i = 0; i < 4; i++) {
            for (let j = 0; j < 4; j++) {
                if ((i + j) % 2 === 0) continue;
                ctx.fillStyle = pc;
                ctx.fillRect(i * cell, j * cell, cell, cell);
            }
        }
    } else if (pat === 'stripes') {
        ctx.fillStyle = pc;
        [0.2, 0.5, 0.8].forEach(f => ctx.fillRect(0, Math.round(f * size) - 1, size, 3));
    } else if (pat === 'plaid') {
        ctx.fillStyle = pc;
        [0.18, 0.5, 0.82].forEach(f => ctx.fillRect(Math.round(f * size) - 1, 0, 2, size));
        ctx.fillStyle = pcD;
        [0.25, 0.55, 0.85].forEach(f => ctx.fillRect(0, Math.round(f * size) - 1, size, 2));
    }
}

export function shirtTexture(c, tier = 'high', includeTrim = true) {
    const usePattern = tier !== 'minimum';
    const patKey = usePattern ? `${c.shirt_pattern ?? ''}|${c.pattern_color ?? ''}` : '';
    const key = `shirt|${c.shirt}|${patKey}|${includeTrim ? 'trim' : 'body'}`;
    if (texCache.has(key)) return texCache.get(key);
    const size = 24;
    const { cv, ctx } = pixelNoiseCanvas(c.shirt, size, key, CLOTH_NOISE);
    if (usePattern) _paintShirtPattern(ctx, size, c);
    if (includeTrim) {
        // Collar (top rows) + hem (bottom rows) painted only on full-height torso
        ctx.fillStyle = lighten(c.shirt, 0.18);
        ctx.fillRect(0, 0, size, 2);
        ctx.fillStyle = darken(c.shirt, 0.1);
        ctx.fillRect(0, size - 2, size, 2);
    }
    const tex = canvasToTexture(cv);
    texCache.set(key, tex);
    return tex;
}
