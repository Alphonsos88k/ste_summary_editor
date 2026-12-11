/**
 * @module codex-voxel-expressions
 * Facial expression vocabulary: the 8 canonical expressions, free-text
 * aliases, and the seeded fallback pick when a spec names none.
 */

import { seededRnd } from './codex-voxel-spec-utils.js';

export const EXPRESSIONS = ['smirk', 'grin', 'determined', 'cheerful', 'fierce', 'stoic', 'curious', 'wink'];
export const EXPRESSION_ALIASES = {
    happy: 'cheerful', smile: 'cheerful', smiling: 'cheerful', joy: 'cheerful',
    laugh: 'grin', laughing: 'grin', toothy: 'grin', beaming: 'grin',
    angry: 'fierce', scowl: 'fierce', furious: 'fierce', snarl: 'fierce',
    serious: 'stoic', neutral: 'stoic', calm: 'stoic', stern: 'stoic',
    confident: 'smirk', cocky: 'smirk', sly: 'smirk',
    focused: 'determined', resolute: 'determined', intense: 'determined',
    surprised: 'curious', puzzled: 'curious', inquisitive: 'curious',
    playful: 'wink', winking: 'wink', cheeky: 'wink',
};

export function resolveExpression(spec, colors, template) {
    const raw = String(spec?.expression ?? colors?.expression ?? '').toLowerCase().trim();
    if (EXPRESSIONS.includes(raw)) return raw;
    if (EXPRESSION_ALIASES[raw]) return EXPRESSION_ALIASES[raw];
    const seed = String(spec?.seed ?? spec?.name ?? `${colors?.skin ?? ''}|${colors?.hair ?? ''}|${colors?.eye ?? ''}|${template}`);
    const rnd = seededRnd(`expr|${seed}`);
    return EXPRESSIONS[Math.floor(rnd() * EXPRESSIONS.length)];
}
