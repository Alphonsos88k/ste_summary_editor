/**
 * @module codex-voxel-poses
 * Character poses and idle animation: hero, action, floating and relaxed limb
 * poses plus wing flap; applyCharacterPose() runs every frame.
 */

import { rig } from './codex-voxel-runtime.js';

/** @typedef {import('./codex-voxel-outfit-kit.js').CharacterLimbs} CharacterLimbs */

// ─── Character poses & idle motion ────────────────────────────────────────

/**
 * Apply hero stance and breathing bob (never dipping below baseY).
 * @param {any} charGroup
 * @param {CharacterLimbs} limbs
 * @param {number} t
 * @param {number} baseY
 */
function _poseHero(charGroup, limbs, t, baseY) {
    charGroup.position.y = baseY + 0.022 + (Math.sin(t * 0.9) * 0.5 + 0.5) * 0.022;
    charGroup.rotation.x = 0;
    const swing = Math.sin(t * 0.9) * 0.08;
    if (limbs.armL) { limbs.armL.rotation.x = -swing; limbs.armL.rotation.z = -0.07; }
    if (limbs.armR) { limbs.armR.rotation.x = swing; limbs.armR.rotation.z = 0.07; }
    if (limbs.legL) { limbs.legL.rotation.x = swing * 0.35; limbs.legL.rotation.z = -0.03; }
    if (limbs.legR) { limbs.legR.rotation.x = -swing * 0.35; limbs.legR.rotation.z = 0.03; }
}

/**
 * Apply dynamic action stance with forward lean and arm/leg stride.
 * @param {any} charGroup
 * @param {CharacterLimbs} limbs
 * @param {number} t
 * @param {number} baseY
 */
function _poseAction(charGroup, limbs, t, baseY) {
    charGroup.position.y = baseY + 0.082 + (Math.sin(t * 1.6) * 0.5 + 0.5) * 0.018;
    charGroup.rotation.x = 0.07;
    const pulse = Math.sin(t * 1.6) * 0.06;
    if (limbs.armR) { limbs.armR.rotation.x = -0.55 + pulse; limbs.armR.rotation.z = 0.09; }
    if (limbs.armL) { limbs.armL.rotation.x = 0.35 - pulse; limbs.armL.rotation.z = -0.09; }
    if (limbs.legL) { limbs.legL.rotation.x = -0.22; limbs.legL.rotation.z = -0.04; }
    if (limbs.legR) { limbs.legR.rotation.x = 0.22; limbs.legR.rotation.z = 0.04; }
}

/**
 * Apply lifted angelic hover pose with poised arms, dangling feet, and wing flap.
 * @param {any} charGroup
 * @param {CharacterLimbs} limbs
 * @param {number} t
 * @param {number} baseY
 */
function _poseFloating(charGroup, limbs, t, baseY) {
    charGroup.position.y = baseY + 0.35 + Math.sin(t * 1.4) * 0.08;
    charGroup.rotation.x = 0.03;
    const sway = Math.sin(t * 1.4) * 0.05;
    if (limbs.armL) { limbs.armL.rotation.x = -sway; limbs.armL.rotation.z = -0.18; }
    if (limbs.armR) { limbs.armR.rotation.x = sway; limbs.armR.rotation.z = 0.18; }
    if (limbs.legL) { limbs.legL.rotation.x = 0.16 + sway * 0.6; limbs.legL.rotation.z = -0.04; }
    if (limbs.legR) { limbs.legR.rotation.x = 0.24 - sway * 0.6; limbs.legR.rotation.z = 0.04; }
}

/**
 * Apply upright relaxed breathing and subtle limb sway.
 * @param {any} charGroup
 * @param {CharacterLimbs} limbs
 * @param {number} t
 * @param {number} baseY
 */
function _poseRelaxed(charGroup, limbs, t, baseY) {
    charGroup.position.y = baseY + 0.016 + (Math.sin(t * 0.7) * 0.5 + 0.5) * 0.015;
    charGroup.rotation.x = 0;
    const sway = Math.sin(t * 0.7) * 0.05;
    if (limbs.armL) { limbs.armL.rotation.x = -sway; limbs.armL.rotation.z = -0.04; }
    if (limbs.armR) { limbs.armR.rotation.x = sway; limbs.armR.rotation.z = 0.04; }
    if (limbs.legL) { limbs.legL.rotation.x = sway * 0.3; limbs.legL.rotation.z = -0.02; }
    if (limbs.legR) { limbs.legR.rotation.x = -sway * 0.3; limbs.legR.rotation.z = 0.02; }
}

/**
 * Animate optional wing pivots swept cleanly back behind shoulders/arms.
 * @param {CharacterLimbs} limbs
 * @param {string} pose
 * @param {number} t
 */
function _applyWingPose(limbs, pose, t) {
    if (!limbs.wingL && !limbs.wingR) return;
    const isFloat = pose === 'floating';
    const angle = isFloat ? 0.42 + Math.sin(t * 1.8) * 0.12 : 0.4 + Math.sin(t * 0.9) * 0.04;
    if (limbs.wingL) limbs.wingL.rotation.y = -angle;
    if (limbs.wingR) limbs.wingR.rotation.y = angle;
}

/**
 * Pose the character group and its limbs without modifying charGroup.rotation.y.
 * @param {any} charGroup
 * @param {CharacterLimbs} limbs
 * @param {Record<string, any>} spec
 * @param {number} t
 * @param {number} baseY
 */
export function applyCharacterPose(charGroup, limbs, spec, t, baseY) {
    if (!charGroup) return;
    const l = limbs ?? {};
    const pose = (spec?.pose ?? 'hero').toLowerCase();
    const time = Number.isFinite(t) ? t : 0;
    const y0 = Number.isFinite(baseY) ? baseY : -0.3;

    if (pose === 'action') {
        _poseAction(charGroup, l, time, y0);
    } else if (pose === 'floating') {
        _poseFloating(charGroup, l, time, y0);
    } else if (pose === 'relaxed') {
        _poseRelaxed(charGroup, l, time, y0);
    } else {
        _poseHero(charGroup, l, time, y0);
    }
    _applyArmSplay(l);
    _applyWingPose(l, pose, time);
}

/**
 * Swing both arms outward by the body's splay so they clear a wide belly.
 * @param {CharacterLimbs} limbs
 */
function _applyArmSplay(limbs) {
    const splay = rig.armSplay ?? 0;
    if (!splay) return;
    if (limbs.armL) limbs.armL.rotation.z -= splay;
    if (limbs.armR) limbs.armR.rotation.z += splay;
}
