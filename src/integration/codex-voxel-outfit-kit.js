/**
 * @module codex-voxel-outfit-kit
 * Shared outfit kit: JSDoc types (BodyScale, VoxelCtx, CharacterLimbs,
 * StageRefs...), default body landmarks, body-scale normalisation and
 * accessory type lookup.
 */

/**
 * @typedef {Object} BodyScale
 * @property {number} bx
 * @property {number} bz
 * @property {number} [shoulderScale]
 * @property {number} [armW]
 * @property {number} [legW]
 * @property {number} [bellyDepth]
 * @property {number} [waistScale]
 * @property {number} [headW]
 * @property {number} [headH]
 * @property {boolean} [hasShell]
 */

/**
 * @typedef {Object} NormalizedScale
 * @property {number} bx
 * @property {number} bz
 * @property {number} shoulderScale
 * @property {number} armW
 * @property {number} legW
 * @property {number} bellyDepth
 * @property {number} waistScale
 * @property {number} headW
 * @property {number} headH
 * @property {boolean} hasShell
 */

/**
 * @typedef {Object} VoxelCtx
 * @property {any} THREE
 * @property {(w: number, h: number, d: number, color: string, x: number, y: number, z: number) => any} box
 * @property {(mesh: any, rot?: number[]) => any} rotBox
 * @property {(group: any, color: string, specs: Array<any[]>) => void} boxes
 * @property {(w: number, h: number, d: number, color: string, x: number, y: number, z: number, opts?: Record<string, any>) => any} glowBox
 * @property {(hex: string, amt: number) => string} lighten
 * @property {(hex: string, amt: number) => string} darken
 * @property {(a: string, b: string, t: number) => string} mixColor
 * @property {(str: string) => () => number} seededRnd
 * @property {() => any} [toonGradient]
 * @property {Record<string, number>} [Y]
 */

/**
 * @typedef {Object} CharacterLimbs
 * @property {any} [armL]
 * @property {any} [armR]
 * @property {any} [legL]
 * @property {any} [legR]
 * @property {any} [wingL]
 * @property {any} [wingR]
 * @property {any} [headGroup]
 */

/**
 * @typedef {Object} AnimatedMeshRef
 * @property {any} mesh
 * @property {number} baseY
 * @property {number} phase
 */

/**
 * @typedef {Object} StageRefs
 * @property {any} [gridHelper]
 * @property {AnimatedMeshRef[]} [animatedMeshes]
 * @property {boolean} [hasGroundPlate]
 */

// ─── Type definitions for JSDoc / tsc --noEmit ────────────────────────────

// ─── Shared constants ─────────────────────────────────────────────────────

export const DEFAULT_Y = {
    HEAD: 2.65,
    HAIR: 3.17,
    CHEST: 1.4,
    HIP: 0.2,
    SHOE: -0.46,
    COLLAR: 2.05,
    CUFF: 0.8,
};

// ─── Scale & accessory helpers ────────────────────────────────────────────

/**
 * Normalize optional extended build fields so every shell helper sees consistent defaults.
 * @param {BodyScale|null|undefined} bodyScale
 * @returns {NormalizedScale}
 */
export function normalizeScale(bodyScale) {
    return {
        bx: bodyScale?.bx ?? 1,
        bz: bodyScale?.bz ?? 0.62,
        shoulderScale: bodyScale?.shoulderScale ?? 1,
        armW: bodyScale?.armW ?? 0.5,
        legW: bodyScale?.legW ?? 0.44,
        bellyDepth: bodyScale?.bellyDepth ?? 0,
        waistScale: bodyScale?.waistScale ?? 1,
        headW: bodyScale?.headW ?? 1,
        headH: bodyScale?.headH ?? 1,
        hasShell: Boolean(bodyScale?.hasShell),
    };
}

/**
 * Return the normalized accessory type string in lowercase.
 * @param {unknown} acc
 * @returns {string}
 */
export function accTypeLower(acc) {
    if (typeof acc === 'string') return acc.toLowerCase();
    if (typeof acc === 'object' && acc !== null && 'type' in acc) {
        return String(/** @type {{ type?: unknown }} */ (acc).type ?? '').toLowerCase();
    }
    return '';
}
