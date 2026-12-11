/**
 * @module codex-voxel-materials
 * Materials and box-mesh primitives (bevelled box, textured box, glow box,
 * batch boxes) plus makeVoxelCtx(), the drawing kit handed to the hair,
 * outfit, wing and prop builders.
 *
 * Render quality follows the spec tier (setRenderTier, called before every
 * build): 'minimum' keeps flat toon materials; 'medium'/'high' get the soft
 * look — matte Lambert materials (pure diffuse, no specular sheen), a fresnel
 * rim light and bloom-like halos on emissive props.
 *
 * Shading is deliberately UNIFORM: boxes keep flat face normals and get no
 * per-box gradient, AO band or edge texture, so a whole surface (a shirt, a
 * head of hair made of many locks) lights evenly and depth comes from the
 * real shadow map. Per-box shading made every hair lock / cloth fold catch
 * its own highlight, which read as a noisy "reflective" look.
 */

import { darken, lighten, mixColor } from './codex-voxel-color.js';
import { BODY_Y, THREE, rig } from './codex-voxel-runtime.js';
import { seededRnd } from './codex-voxel-spec-utils.js';
import { radialGlowTex, toonGradient } from './codex-voxel-textures.js';

export { setRimTarget } from './codex-voxel-rim.js';

let _soft      = false;   // medium/high tier soft-shading path
let _haloCount = 0;       // halos used by the current build (capped)
const _HALO_CAP = 18;

/**
 * Select the material path for the next build.
 * @param {string} tier 'minimum' | 'medium' | 'high'
 */
export function setRenderTier(tier) {
    _soft = tier === 'medium' || tier === 'high';
    _haloCount = 0;
}

/** @returns {boolean} true when the soft (medium/high) material path is active */
export function isSoftShading() { return _soft; }

// Soft path: matte Lambert (pure diffuse, no specular) + real scene rim light. Minimum: toon ramp.
// `vertexColors` is opt-in (only meshes that explicitly pass it).
/** @param {Record<string, any>} [opts] */
export function toonMat(opts = {}) {
    const rest = { ...opts };
    delete rest.roughness;   // Lambert/Toon have no PBR params
    delete rest.metalness;
    if (!_soft) return new THREE.MeshToonMaterial({ gradientMap: toonGradient(), ...rest });
    return new THREE.MeshLambertMaterial({ flatShading: true, ...rest });
}

/**
 * Plain box geometry with flat face normals (uniform shading per face).
 * Kept under its old name so callers don't change; `_ao` is ignored now.
 * @param {number} w @param {number} h @param {number} d @param {number} [_ao]
 */
export function smoothBevelBoxGeo(w, h, d, _ao) {
    return new THREE.BoxGeometry(w, h, d);
}

/**
 * Box with a texture on all faces (torso/limbs — bands wrap consistently).
 * Pass `tex` as `{ map, ao }` to tune the baked occlusion (1 = none).
 * @param {number} w @param {number} h @param {number} d
 * @param {any} tex texture, or { map, ao }
 * @param {number} x @param {number} y @param {number} z
 */
export function texBox(w, h, d, tex, x, y, z) {
    const map = tex?.isTexture ? tex : tex?.map;
    const ao = tex?.isTexture ? undefined : tex?.ao;
    const mesh = new THREE.Mesh(smoothBevelBoxGeo(w, h, d, ao), toonMat({ map }));
    mesh.castShadow    = true;
    mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
    return mesh;
}

export function rotBox(mesh, rot) {
    if (rot) mesh.rotation.set(rot[0] ?? 0, rot[1] ?? 0, rot[2] ?? 0);
    return mesh;
}

export function box(w, h, d, color, x, y, z) {
    const mesh = new THREE.Mesh(
        smoothBevelBoxGeo(w, h, d),
        toonMat({ color: new THREE.Color(color) }),
    );
    mesh.castShadow    = true;
    mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
    return mesh;
}

export function noShadowBox(w, h, d, color, x, y, z) {
    const mesh = box(w, h, d, color, x, y, z);
    mesh.castShadow = false;
    return mesh;
}

// Same-color batch: specs are [w, h, d, x, y, z, rot?]
export function boxes(group, color, specs) {
    specs.forEach(([w, h, d, x, y, z, rot]) => group.add(rotBox(box(w, h, d, color, x, y, z), rot)));
}

// Bloom-like halo: additive camera-facing glow sprite around an emissive box
function _addHalo(mesh, col, w, h, d, intensity) {
    const dims = [w, h, d].sort((a, b) => b - a);
    const span = Math.sqrt(dims[0] * dims[1]);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: radialGlowTex(), color: col, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, opacity: Math.min(0.75, 0.32 + intensity * 0.18), fog: false,
    }));
    const s = span * 2.6 + 0.22;
    sprite.scale.set(s, s, 1);
    sprite.raycast = () => {};
    mesh.add(sprite);
}

/**
 * @param {number} w
 * @param {number} h
 * @param {number} d
 * @param {string} color
 * @param {number} x
 * @param {number} y
 * @param {[number, Record<string, any>?]} rest
 * @returns {any}
 */
export function glowBox(w, h, d, color, x, y, ...rest) {
    const [z, opts = {}] = rest;
    const col = new THREE.Color(color);
    const intensity = opts.intensity ?? opts.emissiveIntensity ?? 1.2;
    const mat = new THREE.MeshStandardMaterial({
        color:             col,
        emissive:          col,
        emissiveIntensity: intensity,
        roughness:         opts.roughness ?? 0.35,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    const wantsHalo = opts.halo ?? (Math.max(w, h, d) >= 0.13 && intensity >= 1);
    if (_soft && wantsHalo && _haloCount < _HALO_CAP) {
        _haloCount++;
        _addHalo(mesh, col, w, h, d, intensity);
    }
    return mesh;
}

export function makeVoxelCtx() {
    return {
        THREE,
        box:          box,
        noShadowBox:  noShadowBox,
        rotBox:       rotBox,
        boxes:        boxes,
        glowBox:      glowBox,
        toonGradient: toonGradient,
        lighten:      lighten,
        darken:       darken,
        mixColor:     mixColor,
        seededRnd:    seededRnd,
        Y:            BODY_Y,
        headW:        rig.bodyScale?.headW ?? 1,
        headH:        rig.bodyScale?.headH ?? 1,
    };
}
