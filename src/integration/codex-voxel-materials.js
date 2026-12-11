/**
 * @module codex-voxel-materials
 * Toon materials and box-mesh primitives (bevelled box, textured box, glow
 * box, batch boxes) plus makeVoxelCtx(), the drawing kit handed to the hair,
 * outfit, wing and prop builders.
 */

import { darken, lighten, mixColor } from './codex-voxel-color.js';
import { BODY_Y, THREE, rig } from './codex-voxel-runtime.js';
import { seededRnd } from './codex-voxel-spec-utils.js';
import { edgeTex, toonGradient } from './codex-voxel-textures.js';

export function toonMat(opts) {
    return new THREE.MeshToonMaterial({ gradientMap: toonGradient(), ...opts });
}

// Blend each box vertex normal gently toward its corner sign so GPU shading wraps
// smoothly across faces and catches subtle beveled rim highlights without extra triangles.
export function smoothBevelBoxGeo(w, h, d) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const pos = geo.attributes?.position;
    const norm = geo.attributes?.normal;
    if (!pos || !norm) return geo;
    for (let i = 0; i < pos.count; i++) {
        const bx = norm.getX(i) + Math.sign(pos.getX(i)) * 0.24;
        const by = norm.getY(i) + Math.sign(pos.getY(i)) * 0.24;
        const bz = norm.getZ(i) + Math.sign(pos.getZ(i)) * 0.24;
        const len = Math.hypot(bx, by, bz) || 1;
        norm.setXYZ(i, bx / len, by / len, bz / len);
    }
    norm.needsUpdate = true;
    return geo;
}

// Box with a texture on all faces (torso/limbs — bands wrap consistently)
export function texBox(w, h, d, tex, x, y, z) {
    const mesh = new THREE.Mesh(smoothBevelBoxGeo(w, h, d), toonMat({ map: tex }));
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
        new THREE.MeshToonMaterial({
            color:       new THREE.Color(color),
            map:         edgeTex(),
            gradientMap: toonGradient(),
        })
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
    const mat = new THREE.MeshStandardMaterial({
        color:             col,
        emissive:          col,
        emissiveIntensity: opts.intensity ?? opts.emissiveIntensity ?? 1.2,
        roughness:         opts.roughness ?? 0.35,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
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
