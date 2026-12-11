/**
 * @module codex-voxel-runtime
 * Shared runtime state for the voxel renderer modules: the live Three.js
 * namespace (set once by initVoxel), body landmark heights, the rig of the
 * character currently on stage (limbs, body scale, base Y) and stage refs.
 */

// Live Three.js namespace: null until initVoxel() loads it. Importers read it
// through the ES live binding; only setThree() may assign it.
export let THREE = null;

export function setThree(mod) { THREE = mod; }

export const CHAR_BASE_Y = -0.3;

/**
 * Live state of the character currently being built/animated. Shared by the
 * body, face, accessory and render-loop modules (ES imports are read-only, so
 * the state lives on one mutable object instead of separate `let` bindings).
 *
 * Clothing layer rule: every overlay must sit strictly OUTSIDE the surface it
 * covers — never share a face plane (coplanar faces z-fight and shimmer).
 * Layer offsets from the torso surface: hem +0.02 · pattern +0.035 · belt
 * +0.06. Belt sizes off the live body scale (`rig.bodyScale`) so it clears
 * every build.
 * @type {{
 *   limbs: { armL: any, armR: any, legL: any, legR: any, wingL: any, wingR: any, headGroup: any },
 *   bodyScale: { buildKey: string, bx: number, bz: number, shoulderScale: number, waistScale: number, bellyDepth: number, armW: number, legW: number, headW: number, headH: number, heightScale: number, hasShell: boolean },
 *   charBaseY: number,
 *   heightScale: number,
 *   armSplay: number,
 * }}
 */
export const rig = {
    // Limb & wing pivot groups — referenced by pose & idle animation in the render loop
    limbs:       { armL: null, armR: null, legL: null, legR: null, wingL: null, wingR: null, headGroup: null },
    bodyScale:   { buildKey: 'medium', bx: 1, bz: 0.62, shoulderScale: 1, waistScale: 1, bellyDepth: 0, armW: 0.5, legW: 0.44, headW: 1, headH: 1, heightScale: 1, hasShell: false },
    charBaseY:   CHAR_BASE_Y,
    heightScale: 1.0,
    // Extra outward arm angle (radians) so arms clear a wide belly/hips — set by body.js, read by poses
    armSplay:    0,
};

/** @type {{ gridHelper: any, animatedMeshes: Array<{ mesh: any, baseY: number, phase: number }>, hasGroundPlate?: boolean }} */
export const stageRefs   = { gridHelper: null, animatedMeshes: [], hasGroundPlate: false };

// ─── Body landmark Y positions ────────────────────────────────────────────

export const BODY_Y = {
    HEAD:    2.65,
    HAIR:    3.17,
    CHEST:   1.4,
    HIP:     0.2,
    SHOE:   -0.46,
    COLLAR:  2.05,
    CUFF:    0.8,
};
