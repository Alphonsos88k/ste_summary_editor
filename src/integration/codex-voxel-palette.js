/**
 * @module codex-voxel-palette
 * Pure colour-palette helpers for spec generation (no Three.js): perceptual
 * OKLab distance / lightness / hue, species eye palettes, and the contrast
 * guard that keeps random characters readable (skin vs hair vs top vs bottom
 * vs accent never collapse into one hue family).
 */

// ─── OKLab colour science ─────────────────────────────────────────────────

function _hexToSrgb(hex) {
    let h = String(hex || '#808080').trim().replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h.slice(0, 6), 16);
    if (Number.isNaN(n)) return [0.5, 0.5, 0.5];
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** @returns {[number, number, number]} OKLab [L, a, b] */
export function toOklab(hex) {
    const lin = _hexToSrgb(hex).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const [r, g, b] = lin;
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
        0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    ];
}

/** Perceptual colour distance (OKLab ΔE, ~0 = same, 0.1 = clearly different). */
export function colorDistance(a, b) {
    const [l1, a1, b1] = toOklab(a);
    const [l2, a2, b2] = toOklab(b);
    return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

export function lightnessOf(hex) { return toOklab(hex)[0]; }

/** Hue in degrees (0..360) and chroma of a colour. */
export function hueChroma(hex) {
    const [, a, b] = toOklab(hex);
    const hue = (Math.atan2(b, a) * 180) / Math.PI;
    return { hue: (hue + 360) % 360, chroma: Math.hypot(a, b) };
}

/** True when a colour reads as green (foliage-like). */
export function isGreenish(hex) {
    const { hue, chroma } = hueChroma(hex);
    return chroma > 0.05 && hue >= 95 && hue <= 180;
}

function _minDistance(hex, others) {
    let min = Infinity;
    for (const o of others) {
        if (o) min = Math.min(min, colorDistance(hex, o));
    }
    return min;
}

/**
 * Pick a colour from `palette` that stays at least `minDist` away from every
 * colour in `avoid`. Random among the passing candidates; if none passes,
 * the candidate with the largest minimum distance wins.
 * @param {string[]} palette
 * @param {Array<string|undefined>} avoid
 * @param {number} minDist
 * @param {() => number} rnd
 * @param {(hex: string) => boolean} [filter]
 */
export function pickContrasting(palette, avoid, minDist, rnd, filter = () => true) {
    const pool = palette.filter(filter);
    const usable = pool.length ? pool : palette;
    const passing = usable.filter(c => _minDistance(c, avoid) >= minDist);
    if (passing.length) return passing[Math.floor(rnd() * passing.length)];
    return usable.reduce((best, c) => (_minDistance(c, avoid) > _minDistance(best, avoid) ? c : best), usable[0]);
}

// ─── Palettes ─────────────────────────────────────────────────────────────

/** Clothing tops: saturated mid tones plus a few lights and darks. */
export const TOP_PALETTE = [
    '#357a8a', '#2a8a88', '#3a6ec8', '#4e5fb0', '#7c48b8', '#a03a5a', '#b83a30',
    '#c86a28', '#d8a438', '#5a8a38', '#3a7a50', '#eae4d4', '#d8c09c', '#8c96a4',
    '#3b4c68', '#5e3424', '#6c3468', '#e8b840', '#4aa0c8', '#c84a78',
];

/** Trousers: grounded neutrals and darker tones. */
export const BOTTOM_PALETTE = [
    '#5a5640', '#3a342c', '#463628', '#2c303a', '#4b4238', '#4e6ca8', '#584488',
    '#6c4a2c', '#2e3e5a', '#5a5e66', '#8a7a5a', '#3e5a3a', '#7a3a2a', '#d8ccb0',
];

/** Accent trim / prop colours: bright, light enough to pop on dark outfits. */
export const ACCENT_PALETTE = [
    '#d8a438', '#e84855', '#3bc4a8', '#5299e8', '#e88a28', '#a064e8', '#48b860',
    '#f0d060', '#f2f0ea', '#66d9e8', '#ff9a6a', '#c8e04a',
];

/** Natural hair colours (plus two fantasy dyes). */
export const HAIR_PALETTE = [
    '#241c18', '#3a2418', '#5a361c', '#8c4e24', '#b86a30', '#d89a38', '#e6c058',
    '#c84228', '#eae6dc', '#9ca0a8', '#4a5898', '#6c3468',
];

/** Plausible eye colours per species; no pink/magenta unless notes ask. */
const _EYE_PALETTES = {
    human:   ['#6a4428', '#4a2e1c', '#3c8ee8', '#58a8d8', '#3ca858', '#5a8a48', '#8c6238', '#7a8a96'],
    elf:     ['#58c8f0', '#3ca858', '#40d0c0', '#8cd860', '#e6b84c', '#9ab8e8'],
    orc:     ['#e8a028', '#f0c030', '#d87818', '#c8281c', '#e8c860'],
    lion:    ['#f0a028', '#e8b830', '#d88a20', '#c89838'],
    raccoon: ['#3a2418', '#241814', '#5a3a22', '#2a2a30'],
    anthro:  ['#e8a028', '#5a3a22', '#3ca858', '#3c8ee8', '#d8b040'],
    monster: ['#e8a028', '#f0c030', '#c8281c', '#e8e050'],
    robot:   ['#38b6ff', '#40d0c0', '#e84855', '#f0c030', '#7cf0ff'],
};

export function eyePaletteFor(species, template) {
    const sp = String(species ?? '').toLowerCase();
    if (_EYE_PALETTES[sp]) return _EYE_PALETTES[sp];
    if (template === 'anthro_biped') return _EYE_PALETTES.anthro;
    if (template === 'monster') return _EYE_PALETTES.monster;
    if (template === 'robot') return _EYE_PALETTES.robot;
    return _EYE_PALETTES.human;
}

export function pickSpeciesEye(species, template, rnd) {
    const pal = eyePaletteFor(species, template);
    return pal[Math.floor(rnd() * pal.length)];
}

// ─── Contrast guard ───────────────────────────────────────────────────────

const _MIN_TOP_SKIN = 0.13;
const _MIN_TOP_BOTTOM = 0.12;
const _MIN_HAIR_SKIN = 0.12;
const _MIN_ACCENT = 0.14;

/** The colour that reads as the character's "top" for the current outfit. */
export function topSlot(colors) {
    const outfit = String(colors?.outfit_style ?? '').toLowerCase();
    if (/armor|knight/.test(outfit) && colors.armor) return 'armor';
    if (/open_jacket|coat/.test(outfit) && colors.jacket) return 'jacket';
    return 'shirt';
}

function _hueGap(a, b) {
    const d = Math.abs(a - b);
    return Math.min(d, 360 - d);
}

/** Largest group of tinted colours within 32° hue, and that group's hue. */
function _hueFamily(hexes) {
    const tinted = hexes.map(hueChroma).filter(h => h.chroma > 0.045);
    let best = { count: 0, hue: 0 };
    for (const a of tinted) {
        const n = tinted.filter(b => _hueGap(a.hue, b.hue) < 32).length;
        if (n > best.count) best = { count: n, hue: a.hue };
    }
    return best;
}

function _fixHairVsSkin(c, rnd, keepHair) {
    if (keepHair || !c.hair || colorDistance(c.hair, c.skin) >= _MIN_HAIR_SKIN) return;
    c.hair = pickContrasting(HAIR_PALETTE, [c.skin], _MIN_HAIR_SKIN + 0.04, rnd);
}

function _fixTop(c, rnd) {
    const slot = topSlot(c);
    const avoid = [c.skin, c.hair];
    if (_minDistance(c[slot], avoid) >= _MIN_TOP_SKIN) return;
    c[slot] = pickContrasting(TOP_PALETTE, avoid, _MIN_TOP_SKIN + 0.04, rnd);
    if (slot !== 'shirt' && _minDistance(c.shirt, [c[slot]]) < 0.05) {
        c.shirt = pickContrasting(TOP_PALETTE, [c[slot], c.skin], _MIN_TOP_SKIN, rnd);
    }
}

function _fixBottom(c, rnd) {
    const top = c[topSlot(c)];
    if (_minDistance(c.pants, [top, c.skin]) >= _MIN_TOP_BOTTOM) return;
    c.pants = pickContrasting(BOTTOM_PALETTE, [top, c.skin], _MIN_TOP_BOTTOM + 0.04, rnd);
}

function _breakMonochrome(c, rnd) {
    const slot = topSlot(c);
    const family = _hueFamily([c.skin, c.hair, c[slot], c.pants]);
    if (family.count < 3) return;
    const awayFromFamily = (/** @type {string} */ hex) => {
        const { hue, chroma } = hueChroma(hex);
        return chroma < 0.04 || _hueGap(hue, family.hue) > 70;
    };
    c.pants = pickContrasting(BOTTOM_PALETTE, [c[slot], c.skin], _MIN_TOP_BOTTOM, rnd, awayFromFamily);
    if (_hueFamily([c.skin, c.hair, c[slot], c.pants]).count >= 3) {
        c[slot] = pickContrasting(TOP_PALETTE, [c.skin, c.hair, c.pants], _MIN_TOP_SKIN, rnd, awayFromFamily);
    }
}

/** Accent must pop against top, bottom and skin (light accent on dark palettes). */
export function ensureAccentContrast(c, rnd) {
    const top = c[topSlot(c)];
    const avoid = [top, c.pants, c.skin];
    const avgL = (lightnessOf(top) + lightnessOf(c.pants) + lightnessOf(c.skin)) / 3;
    const darkPalette = avgL < 0.48;
    const okAccent = _minDistance(c.accent, avoid) >= _MIN_ACCENT && (!darkPalette || lightnessOf(c.accent) > 0.7);
    if (okAccent) return;
    const filter = darkPalette ? (/** @type {string} */ hex) => lightnessOf(hex) > 0.7 : () => true;
    c.accent = pickContrasting(ACCENT_PALETTE, avoid, _MIN_ACCENT + 0.03, rnd, filter);
}

/**
 * Mutates `colors` so skin, hair, top, bottom and accent stay readable:
 * minimum perceptual distance between neighbours, never 3+ slots in one hue
 * family, and dark palettes get a light accent.
 * @param {Record<string, any>} colors
 * @param {() => number} rnd
 * @param {{ keepHair?: boolean }} [opts] keepHair: species with fixed fur/mane colour
 */
export function ensurePaletteContrast(colors, rnd, opts = {}) {
    _fixHairVsSkin(colors, rnd, opts.keepHair);
    _fixTop(colors, rnd);
    _fixBottom(colors, rnd);
    _breakMonochrome(colors, rnd);
    ensureAccentContrast(colors, rnd);
    return colors;
}

/** Smallest pairwise distance between the five readable slots (for stats). */
export function minPaletteContrast(colors) {
    const top = colors[topSlot(colors)];
    const pairs = [[top, colors.skin], [top, colors.pants], [colors.accent, top], [colors.pants, colors.skin]];
    return Math.min(...pairs.map(([a, b]) => colorDistance(a, b)));
}
