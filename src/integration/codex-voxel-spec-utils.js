/**
 * @module codex-voxel-spec-utils
 * Small pure helpers shared by spec and render code: the deterministic seeded
 * PRNG (mulberry32) and accessory-object accessors (type / colour / size scale).
 */

// Deterministic PRNG (mulberry32) — same seed = same hair every rerender,
// so a character's look is stable across sessions
export function seededRnd(str) {
    let h = 1779033703;
    for (let i = 0; i < str.length; i++) {
        h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
        h = (h << 13) | (h >>> 19);
    }
    return function () {
        h = Math.imul(h ^ (h >>> 16), 2246822507);
        h = Math.imul(h ^ (h >>> 13), 3266489909);
        h ^= h >>> 16;
        return (h >>> 0) / 4294967296;
    };
}

// ─── Accessory object helpers ─────────────────────────────────────────────

export function accessoryType(a)      { return typeof a === 'string' ? a : (a?.type ?? ''); }
export function accessoryColor(a, fb) { return typeof a === 'string' ? fb : (a?.color || fb); }
export function accessoryScale(a) {
    if (typeof a === 'string') return 1;
    return ({ small: 0.72, medium: 1, large: 1.35 })[a?.size] ?? 1;
}

/**
 * Whole-word regex from a list of alternatives (each may itself be a small
 * regex fragment), plus an optional trailing fragment such as a lookahead.
 * Keeps long keyword lists readable instead of one giant regex literal.
 * @param {string[]} words
 * @param {string} [tail]
 */
export function wordRx(words, tail = '') {
    return new RegExp(`\\b(?:${words.join('|')})\\b${tail}`);
}
