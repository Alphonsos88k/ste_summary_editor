/**
 * @module codex-voxel-body-scale
 * Body build normalisation: build profiles and aliases, shoulder width,
 * height and belly presets -> the bodyScale object (bx, bz, limb widths, head
 * size, waist, belly depth, height scale).
 */

// ─── Build profiles & presets ─────────────────────────────────────────────

const _BUILD_ALIASES = {
    thin: 'skinny', slender: 'skinny', lanky: 'skinny', gaunt: 'skinny', wiry: 'skinny',
    petite: 'slim', lean: 'slim',
    buff: 'muscular', athletic: 'muscular', broad: 'muscular', heroic: 'muscular', brawny: 'muscular', jacked: 'muscular',
    bulky: 'stocky', stout: 'stocky', burly: 'stocky',
    chubby: 'fat', heavy: 'fat', rotund: 'fat', obese: 'fat', plump: 'fat', portly: 'fat',
};

const _BUILD_PROFILES = {
    skinny:   { bx: 0.70, bz: 0.44, waistScale: 0.84, bellyDepth: 0,    armW: 0.33, legW: 0.29, headW: 0.90, headH: 1.0,  heightScale: 1.04 },
    slim:     { bx: 0.84, bz: 0.52, waistScale: 0.92, bellyDepth: 0,    armW: 0.40, legW: 0.36, headW: 0.95, headH: 1.0,  heightScale: 1.02 },
    medium:   { bx: 1.0,  bz: 0.62, waistScale: 1.0,  bellyDepth: 0,    armW: 0.50, legW: 0.44, headW: 1.0,  headH: 1.0,  heightScale: 1.0  },
    muscular: { bx: 1.24, bz: 0.70, waistScale: 0.82, bellyDepth: 0,    armW: 0.58, legW: 0.50, headW: 1.02, headH: 1.0,  heightScale: 1.02 },
    stocky:   { bx: 1.22, bz: 0.74, waistScale: 1.06, bellyDepth: 0.10, armW: 0.58, legW: 0.52, headW: 1.05, headH: 0.96, heightScale: 0.95 },
    fat:      { bx: 1.38, bz: 0.86, waistScale: 1.14, bellyDepth: 0.22, armW: 0.64, legW: 0.58, headW: 1.10, headH: 0.96, heightScale: 0.96 },
    tall:     { bx: 0.94, bz: 0.58, waistScale: 0.94, bellyDepth: 0,    armW: 0.46, legW: 0.42, headW: 0.96, headH: 1.02, heightScale: 1.08 },
    short:    { bx: 0.90, bz: 0.58, waistScale: 1.02, bellyDepth: 0.04, armW: 0.46, legW: 0.42, headW: 1.04, headH: 0.98, heightScale: 0.90 },
};

const _SHOULDER_WIDTH_MAP = {
    narrow: 0.84,
    slender: 0.84,
    normal: 1.0,
    standard: 1.0,
    medium: 1.0,
    wide: 1.18,
    broad: 1.18,
    heroic: 1.30,
};

const _HEIGHT_PRESET_MAP = {
    tiny: 0.84,
    mini: 0.84,
    miniature: 0.84,
    short: 0.88,
    compact: 0.88,
    dwarf: 0.88,
    petite: 0.90,
    average: 1.0,
    normal: 1.0,
    medium: 1.0,
    standard: 1.0,
    tall: 1.10,
    lanky: 1.10,
    giant: 1.18,
    towering: 1.18,
};

const _BELLY_PRESET_MAP = {
    flat: 0,
    none: 0,
    lean: 0,
    slim: 0,
    soft: 0.06,
    slight: 0.06,
    chubby: 0.12,
    stocky: 0.12,
    potbelly: 0.22,
    round: 0.22,
    rotund: 0.22,
    heavy: 0.22,
    fat: 0.22,
};

function _normalizeBuild(rawBuild) {
    const key = String(rawBuild ?? 'medium').toLowerCase().trim();
    if (_BUILD_PROFILES[key]) return key;
    if (_BUILD_ALIASES[key]) return _BUILD_ALIASES[key];
    return 'medium';
}

function _normalizeShoulderScale(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) {
        return Math.max(0.75, Math.min(1.36, raw));
    }
    const str = String(raw ?? '').toLowerCase().trim();
    if (!str) return 1.0;
    if (_SHOULDER_WIDTH_MAP[str] !== undefined) return _SHOULDER_WIDTH_MAP[str];
    const parsed = Number(str);
    if (Number.isFinite(parsed)) return Math.max(0.75, Math.min(1.36, parsed));
    return 1.0;
}

function _normalizeHeightScale(raw, fallback) {
    if (raw === undefined || raw === null || raw === '') return fallback;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
        return Math.max(0.80, Math.min(1.20, raw));
    }
    const str = String(raw).toLowerCase().trim();
    if (_HEIGHT_PRESET_MAP[str] !== undefined) return _HEIGHT_PRESET_MAP[str];
    const parsed = Number(str);
    if (Number.isFinite(parsed)) return Math.max(0.80, Math.min(1.20, parsed));
    return fallback;
}

function _normalizeBellyDepth(raw, fallback) {
    if (raw === undefined || raw === null || raw === '') return fallback;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
        return Math.max(0, Math.min(0.24, raw));
    }
    const str = String(raw).toLowerCase().trim();
    if (_BELLY_PRESET_MAP[str] !== undefined) return _BELLY_PRESET_MAP[str];
    const parsed = Number(str);
    if (Number.isFinite(parsed)) return Math.max(0, Math.min(0.24, parsed));
    return fallback;
}

export function buildScale(build, shoulderWidth, overrides = {}) {
    const buildKey = _normalizeBuild(build);
    const prof = _BUILD_PROFILES[buildKey];
    const shoulderScale = _normalizeShoulderScale(shoulderWidth);
    const bellyDepth = _normalizeBellyDepth(overrides?.belly, prof.bellyDepth);
    const heightScale = _normalizeHeightScale(overrides?.height_scale ?? overrides?.height, prof.heightScale);
    const waistScale = bellyDepth >= 0.14 ? Math.max(prof.waistScale, 1 + bellyDepth * 0.55) : prof.waistScale;
    return {
        buildKey,
        ...prof,
        shoulderScale,
        bellyDepth,
        heightScale,
        waistScale,
        hasShell: false,
    };
}
