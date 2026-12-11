/**
 * @module codex-voxel-rim
 * Fresnel rim light for the soft (medium/high) material path: a shader patch
 * that adds a coloured glow on surfaces seen edge-on, so a dark character
 * still separates from a dark stage. Two shared uniform sets — character and
 * scenery — recoloured per stage by codex-voxel-stage.
 */

import { THREE } from './codex-voxel-runtime.js';

/** @typedef {{ color: { value: any }, strength: { value: number }, power: { value: number } }} RimUniforms */

/** @type {Record<'char'|'scene', RimUniforms|null>} */
const _rims = { char: null, scene: null };
let _target = 'char';

function _uniforms(kind) {
    if (!_rims[kind]) {
        _rims[kind] = {
            color:    { value: new THREE.Color(0xfff0dc) },
            strength: { value: kind === 'char' ? 0.35 : 0.12 },
            power:    { value: 3.2 },
        };
    }
    return _rims[kind];
}

/**
 * Choose which rim set materials built from now on use.
 * @param {'char'|'scene'} kind
 */
export function setRimTarget(kind) { _target = kind === 'scene' ? 'scene' : 'char'; }

/** @returns {'char'|'scene'} */
export function rimTarget() { return /** @type {'char'|'scene'} */ (_target); }

/**
 * Recolour a rim set (called by the stage presets).
 * @param {'char'|'scene'} kind
 * @param {number|string} color
 * @param {number} strength
 */
export function setRimLight(kind, color, strength) {
    const u = _uniforms(kind);
    u.color.value.set(color);
    u.strength.value = strength;
}

/** Drop the uniform sets (renderer disposed; THREE may be reloaded). */
export function resetRimUniforms() {
    _rims.char = null;
    _rims.scene = null;
}

const _RIM_GLSL = `
    float seRimF = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
    outgoingLight += seRimColor * (pow(seRimF, seRimPower) * seRimStrength);
`;

/**
 * Patch a built-in lit material with the fresnel rim term.
 * @param {any} mat
 * @param {'char'|'scene'} kind
 * @returns {any} the same material
 */
export function attachRim(mat, kind) {
    const u = _uniforms(kind);
    mat.onBeforeCompile = shader => {
        shader.uniforms.seRimColor = u.color;
        shader.uniforms.seRimStrength = u.strength;
        shader.uniforms.seRimPower = u.power;
        shader.fragmentShader = shader.fragmentShader
            .replace('void main() {', 'uniform vec3 seRimColor;\nuniform float seRimStrength;\nuniform float seRimPower;\nvoid main() {')
            .replace('#include <opaque_fragment>', `${_RIM_GLSL}\n#include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => `se-rim-${kind}`;
    return mat;
}
