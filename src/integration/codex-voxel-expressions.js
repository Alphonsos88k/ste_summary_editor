/**
 * @module codex-voxel-expressions
 * Facial expression vocabulary: the canonical expressions the face painter
 * knows, free-text aliases (incl. plurals / -ly forms), a weighted random
 * pick for variety, and the seeded fallback when a spec names none.
 */

import { seededRnd } from './codex-voxel-spec-utils.js';

export const EXPRESSIONS = ['smirk', 'grin', 'determined', 'cheerful', 'fierce', 'stoic', 'curious', 'wink', 'sad', 'sleepy'];
export const EXPRESSION_ALIASES = {
    happy: 'cheerful', smile: 'cheerful', smiling: 'cheerful', joy: 'cheerful', joyful: 'cheerful',
    friendly: 'cheerful', sweet: 'cheerful', gentle: 'cheerful',
    laugh: 'grin', laughing: 'grin', toothy: 'grin', beaming: 'grin', excited: 'grin', grinning: 'grin',
    mischievous: 'grin', manic: 'grin', ecstatic: 'grin',
    angry: 'fierce', scowl: 'fierce', scowling: 'fierce', furious: 'fierce', snarl: 'fierce',
    snarling: 'fierce', rage: 'fierce', raging: 'fierce', menacing: 'fierce', grumpy: 'fierce', hostile: 'fierce',
    serious: 'stoic', neutral: 'stoic', calm: 'stoic', stern: 'stoic', aloof: 'stoic',
    confident: 'smirk', cocky: 'smirk', sly: 'smirk', smug: 'smirk', arrogant: 'smirk', smirking: 'smirk', sarcastic: 'smirk',
    focused: 'determined', resolute: 'determined', intense: 'determined', brave: 'determined',
    surprised: 'curious', shocked: 'curious', astonished: 'curious', amazed: 'curious', startled: 'curious',
    puzzled: 'curious', inquisitive: 'curious', confused: 'curious', wondering: 'curious', nervous: 'curious',
    playful: 'wink', winking: 'wink', cheeky: 'wink', flirty: 'wink', flirtatious: 'wink',
    unhappy: 'sad', sorrowful: 'sad', crying: 'sad', melancholy: 'sad', gloomy: 'sad', tearful: 'sad', depressed: 'sad', mournful: 'sad',
    tired: 'sleepy', drowsy: 'sleepy', sleeping: 'sleepy', exhausted: 'sleepy', bored: 'sleepy', lazy: 'sleepy', weary: 'sleepy',
};

// Readable faces are picked more often; quiet ones (stoic / sad / sleepy) rarely.
const _RANDOM_WEIGHTS = {
    grin: 2, fierce: 2, cheerful: 2, wink: 1.4, smirk: 1.4, curious: 1.4, determined: 1.2,
    stoic: 0.6, sad: 0.35, sleepy: 0.35,
};

/** Map a free-text word to a canonical expression ('' if unknown). */
export function canonicalExpression(word) {
    const raw = String(word ?? '').toLowerCase().trim();
    if (EXPRESSIONS.includes(raw)) return raw;
    if (EXPRESSION_ALIASES[raw]) return EXPRESSION_ALIASES[raw];
    const stem = raw.replace(/(ly|ness)$/, '');
    if (EXPRESSIONS.includes(stem)) return stem;
    return EXPRESSION_ALIASES[stem] ?? '';
}

/** Weighted random expression, never equal to `avoid` (the previous pick). */
export function pickRandomExpression(rnd, avoid = '') {
    const names = EXPRESSIONS.filter(e => e !== avoid);
    const total = names.reduce((s, e) => s + (_RANDOM_WEIGHTS[e] ?? 1), 0);
    let r = rnd() * total;
    for (const e of names) {
        r -= _RANDOM_WEIGHTS[e] ?? 1;
        if (r <= 0) return e;
    }
    return names[names.length - 1];
}

export function resolveExpression(spec, colors, template) {
    const hit = canonicalExpression(spec?.expression ?? colors?.expression ?? '');
    if (hit) return hit;
    const seed = String(spec?.seed ?? spec?.name ?? `${colors?.skin ?? ''}|${colors?.hair ?? ''}|${colors?.eye ?? ''}|${template}`);
    const rnd = seededRnd(`expr|${seed}`);
    return pickRandomExpression(rnd);
}
