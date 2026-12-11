/**
 * @module codex-voxel-stage
 * Stage lighting for the voxel renderer: light rig creation, tone mapping and
 * shadow-map setup, the bright/dark stage presets (background, fog, light
 * colours) and the key-art glow pool / shadow disc / backdrop glow.
 */

import { THREE, stageRefs } from './codex-voxel-runtime.js';

let _lightAmb      = null;
let _lightHemi     = null;
let _lightDir      = null;
let _lightFill     = null;
let _lightTop      = null;
let _glowDisc      = null;
let _shadowDisc    = null;
let _shadowCatcher = null;

let _glowBg        = null;
let _stageTone     = 'auto';   // 'auto' follows spec lighting; or a named stage

// Key, fill, rim, ambient and hemisphere lights — recoloured per stage by applyLighting
export function createStageLights(scene) {
    _lightAmb  = new THREE.AmbientLight(0xffffff, 0.38);
    _lightHemi = new THREE.HemisphereLight(0xfff5e4, 0x6e5644, 0.44);
    _lightDir  = new THREE.DirectionalLight(0xffffff, 1.04);
    _lightFill = new THREE.DirectionalLight(0x8888ff, 0.28);
    // _lightTop doubles as the RIM light — behind and above the character,
    // the signature edge-glow of Minecraft Dungeons cover art
    _lightTop  = new THREE.DirectionalLight(0xffffff, 0.5);
    _lightDir.position.set(3, 6, 5);
    _lightFill.position.set(-3, 1, -2);
    _lightTop.position.set(-1.5, 5, -6);
    scene.add(_lightAmb);
    scene.add(_lightHemi);
    scene.add(_lightDir);
    scene.add(_lightFill);
    scene.add(_lightTop);
}

// ACES filmic tone mapping + soft shadow map; the key light casts the real shadow
export function configureRendererShading(renderer) {
    if ('toneMapping' in renderer && THREE.ACESFilmicToneMapping !== undefined) {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
    }
    // Real shadow mapping — self-shadowing carves the model's definition and
    // grounds it with a true contact shadow (the MC Dungeons render trick)
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type    = THREE.PCFSoftShadowMap;
    _lightDir.castShadow = true;
    _lightDir.shadow.mapSize.set(2048, 2048);
    _lightDir.shadow.bias = -0.0015;
    _lightDir.shadow.normalBias = 0.035;
    const shCam = _lightDir.shadow.camera;
    shCam.near = 1; shCam.far = 25;
    shCam.left = -7; shCam.right = 7; shCam.top = 9; shCam.bottom = -3;
    shCam.updateProjectionMatrix();
}

// Drop every light/glow reference (the scene that owns them is being disposed)
export function resetStageLights() {
    _lightAmb   = null;
    _lightHemi  = null;
    _lightDir   = null;
    _lightFill  = null;
    _lightTop   = null;
    _glowDisc      = null;
    _shadowDisc    = null;
    _shadowCatcher = null;
    _glowBg        = null;
}

// ─── Lighting presets ─────────────────────────────────────────────────────

// ─── Stage presets ────────────────────────────────────────────────────────
// Bright pastel studio stages (reference-art style: character brightly lit on
// a soft gradient, dark contact shadow under the feet) plus two dark stages.
// bright:true → contact shadow + hidden grid; false → additive glow pool.

const _STAGES = {
    //                       bg        amb                 hemi                                 dir (key)                   fill                                rim               glow
    // Bright stages: balanced front irradiance (~2.14 total) so saturated reds/browns stay rich without pink blowout
    bright_warm:  { bright: true,  bg: 0xefe4d0, amb: [0xfff8ee, 0.38], hemi: [0xfff5e4, 0x6e5644, 0.44], dir: [0xfff0da, 1.04, [ 3, 6, 5]], fill: [0xffeedd, 0.28, [-2, 2, 5]],      rim: [0xffb060, 0.72], glow: 0xfff6e8 },
    bright_cool:  { bright: true,  bg: 0x9fc4e8, amb: [0xf0f6ff, 0.38], hemi: [0xf4f8ff, 0x626472, 0.44], dir: [0xffffff, 1.04, [ 3, 6, 5]], fill: [0xe8f2ff, 0.28, [-2, 2, 5]],      rim: [0x6fa8ff, 0.78], glow: 0xeaf4ff },
    bright_green: { bright: true,  bg: 0x9ed49a, amb: [0xf2fff0, 0.38], hemi: [0xfff6e8, 0x5c6648, 0.44], dir: [0xfffbe8, 1.04, [ 3, 6, 5]], fill: [0xf0ffe8, 0.28, [-2, 2, 5]],      rim: [0x60cc70, 0.78], glow: 0xeeffe8 },
    bright_pink:  { bright: true,  bg: 0xe4bcc8, amb: [0xfff4f6, 0.36], hemi: [0xfff4f2, 0x70545a, 0.44], dir: [0xfff2ea, 1.04, [ 3, 6, 5]], fill: [0xfff0f4, 0.28, [-2, 2, 5]],      rim: [0xe07898, 0.78], glow: 0xffeef2 },
    bright_amber: { bright: true,  bg: 0xf0d488, amb: [0xfff8e0, 0.40], hemi: [0xfff5e0, 0x6e543c, 0.44], dir: [0xffe8b0, 1.04, [ 2, 6, 4]], fill: [0xfff0d0, 0.28, [-2, 2, 5]],      rim: [0xff9930, 0.78], glow: 0xfff4d8 },
    dark:         { bright: false, bg: 0x06060c, amb: [0x2c3450, 0.36], hemi: [0x586ea8, 0x241c2c, 0.38], dir: [0xfff4e0, 1.45, [ 4, 7, 4]], fill: [0x6688ff, 0.72, [-2.5, 2.0, 5.2]], rim: [0x587aff, 1.60], glow: 0x383a78 },
    eerie:        { bright: false, bg: 0x040a04, amb: [0x1c3c28, 0.36], hemi: [0x44885a, 0x1e1828, 0.38], dir: [0x78ffaa, 1.20, [ 2, 6, 4]], fill: [0x6644aa, 0.65, [-2.5, 2.0, 5.2]], rim: [0x44ff99, 1.45], glow: 0x225c36 },
};

// Spec "lighting" value → stage (used when the stage tone setting is 'auto')
const _LIGHTING_TO_STAGE = {
    standard: 'bright_warm',
    warm:     'bright_amber',
    cool:     'bright_cool',
    dramatic: 'dark',
    eerie:    'eerie',
};

let _lastLighting = 'standard';

// 'auto' follows the spec's lighting; any _STAGES key forces that stage
export function setStageToneMode(tone) {
    _stageTone = tone ?? 'auto';
}

// Re-run the last spec lighting (after the stage tone setting changed)
export function reapplyLighting(scene) {
    applyLighting(scene, _lastLighting);
}

export function applyLighting(scene, mode) {
    if (!_lightAmb || !_lightDir || !_lightFill) return;
    _lastLighting = mode;
    const key = _stageTone !== 'auto' && _STAGES[_stageTone]
        ? _stageTone
        : (_LIGHTING_TO_STAGE[mode] ?? 'bright_warm');
    const p = _STAGES[key];
    if (scene) {
        scene.background = new THREE.Color(p.bg);
        // Depth haze — pushes the backdrop away from the character like key art
        scene.fog = new THREE.Fog(p.bg, 11, 26);
    }
    _lightAmb.color.setHex(p.amb[0]);    _lightAmb.intensity  = p.amb[1];
    if (_lightHemi && p.hemi) {
        _lightHemi.color.setHex(p.hemi[0]);
        _lightHemi.groundColor.setHex(p.hemi[1]);
        _lightHemi.intensity = p.hemi[2];
    }
    _lightDir.color.setHex(p.dir[0]);    _lightDir.intensity  = p.dir[1];  _lightDir.position.set(...p.dir[2]);
    _lightFill.color.setHex(p.fill[0]);  _lightFill.intensity = p.fill[1]; _lightFill.position.set(...p.fill[2]);
    if (_lightTop) { _lightTop.color.setHex(p.rim[0]); _lightTop.intensity = p.rim[1]; }
    // Bright stage: soft dark contact shadow, no glow pool, no dark grid.
    // Dark stage: additive glow pool, grid visible for depth.
    // Hide _shadowCatcher on diorama base-plates (plate already receives shadows, avoids double-darkening + mid-air shadows).
    if (_glowDisc)   _glowDisc.visible   = !p.bright;
    if (_shadowDisc) _shadowDisc.visible = p.bright;
    if (_shadowCatcher) _shadowCatcher.visible = !stageRefs.hasGroundPlate;
    if (stageRefs.gridHelper) stageRefs.gridHelper.visible = !p.bright;
    if (_glowDisc) _glowDisc.material.color.setHex(p.glow);
    if (_glowBg) {
        _glowBg.material.color.setHex(p.glow);
        // Bright stages: gentle backdrop gradient, not a blown-out hotspot.
        // Dark stages: strong glow silhouetting the character.
        _glowBg.material.opacity = p.bright ? 0.3 : 0.9;
    }
}

// ─── Key-art glow staging ────────────────────────────────────────────────
// A soft light pool under the character + a radial glow behind them — the
// "spotlit hero on a poster" composition from Minecraft Dungeons cover art.

function _radialTexture() {
    const cv  = document.createElement('canvas');
    cv.width  = 256;
    cv.height = 256;
    const ctx = cv.getContext('2d');
    const g   = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
    g.addColorStop(0,   'rgba(255,255,255,0.85)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
    g.addColorStop(1,   'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(cv);
}

export function buildGlow(scene) {
    const tex = _radialTexture();
    const mat = () => new THREE.MeshBasicMaterial({
        map: tex, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, fog: false,
    });

    // Additive glow pool — dark stages only (sized inside 5.4x4.8 diorama slab)
    _glowDisc = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), mat());
    _glowDisc.rotation.x = -Math.PI / 2;
    _glowDisc.position.y = -0.895;
    scene.add(_glowDisc);

    // Soft ambient blob — bright stages only. Sized to stay clear of diorama corner tiles.
    _shadowDisc = new THREE.Mesh(
        new THREE.PlaneGeometry(3.1, 3.1),
        new THREE.MeshBasicMaterial({
            map: tex, transparent: true, depthWrite: false,
            color: 0x000000, opacity: 0.16, fog: false,
        }),
    );
    _shadowDisc.rotation.x = -Math.PI / 2;
    _shadowDisc.position.y = -0.892;
    scene.add(_shadowDisc);

    // Invisible shadow-catcher — receives the REAL cast shadow from the key
    // light on any stage (ShadowMaterial renders only the shadow)
    _shadowCatcher = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.ShadowMaterial({ opacity: 0.3 }),
    );
    _shadowCatcher.rotation.x = -Math.PI / 2;
    _shadowCatcher.position.y = -0.898;
    _shadowCatcher.receiveShadow = true;
    scene.add(_shadowCatcher);

    // Radial gradient behind the character — lighter centre on bright stages,
    // coloured glow on dark ones (the studio-backdrop look from the refs)
    _glowBg = new THREE.Mesh(new THREE.PlaneGeometry(13, 10), mat());
    _glowBg.position.set(0, 1.6, -6.5);
    scene.add(_glowBg);
}
