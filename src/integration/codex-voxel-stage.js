/**
 * @module codex-voxel-stage
 * Stage lighting for the voxel renderer: light rig creation, tone mapping and
 * shadow-map setup, the bright/dark stage presets (background, fog, light
 * colours) and the key-art glow pool / shadow disc / backdrop glow.
 */

import { darken, lighten, mixColor } from './codex-voxel-color.js';
import { setRimLight } from './codex-voxel-rim.js';
import { THREE, stageRefs } from './codex-voxel-runtime.js';
import { backdropGradientTex } from './codex-voxel-textures.js';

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
let _camDist       = 6;        // camera → character distance (fog follows it)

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
        renderer.toneMappingExposure = 1.12;
    }
    // Real shadow mapping — self-shadowing carves the model's definition and
    // grounds it with a true contact shadow. PCF (not PCFSoft) honours
    // shadow.radius: a wide, soft penumbra like the soft-glow references.
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type    = THREE.PCFShadowMap;
    _lightDir.castShadow = true;
    _lightDir.shadow.mapSize.set(1024, 1024);
    _lightDir.shadow.radius = 4.5;
    _lightDir.shadow.bias = -0.0012;
    _lightDir.shadow.normalBias = 0.04;
    const shCam = _lightDir.shadow.camera;
    shCam.near = 1; shCam.far = 25;
    shCam.left = -6.5; shCam.right = 6.5; shCam.top = 8; shCam.bottom = -3;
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

// ─── Stage presets ────────────────────────────────────────────────────────
// Bright pastel studio stages (soft warm key, cool sky fill, warm ground
// bounce, gradient backdrop) plus two dark stages. bright:true → contact
// shadow + hidden grid; false → additive glow pool + stronger rim.
// Every preset passes through _readable() so dark palettes never get crushed.

const _STAGES = {
    //                       bg        amb                 hemi (sky, ground, i)                dir (key)                   fill                                rim               glow
    bright_warm:  { bright: true,  bg: 0xefe4d0, amb: [0xfff8ee, 0.30], hemi: [0xdfe9ff, 0x9a7a58, 0.84], dir: [0xffe6c4, 1.05, [ 3.2, 6.2, 4.8]], fill: [0xdde8ff, 0.42, [-3.2, 2.4, 4.0]], rim: [0xffc890, 0.65], glow: 0xfff6e8 },
    bright_cool:  { bright: true,  bg: 0x9fc4e8, amb: [0xf0f6ff, 0.30], hemi: [0xe4efff, 0x76706a, 0.84], dir: [0xfff4e4, 1.05, [ 3.2, 6.2, 4.8]], fill: [0xd8e8ff, 0.42, [-3.2, 2.4, 4.0]], rim: [0x9cc4ff, 0.65], glow: 0xeaf4ff },
    bright_green: { bright: true,  bg: 0xa8d8a0, amb: [0xf2fff0, 0.30], hemi: [0xeef8ff, 0x7a7656, 0.84], dir: [0xfff0d4, 1.05, [ 3.2, 6.2, 4.8]], fill: [0xe4f0ff, 0.42, [-3.2, 2.4, 4.0]], rim: [0xe8ffc8, 0.65], glow: 0xeeffe8 },
    bright_pink:  { bright: true,  bg: 0xe8c4ce, amb: [0xfff4f6, 0.30], hemi: [0xf0ecff, 0x86646a, 0.84], dir: [0xffeadc, 1.05, [ 3.2, 6.2, 4.8]], fill: [0xe8eaff, 0.42, [-3.2, 2.4, 4.0]], rim: [0xffc0d0, 0.65], glow: 0xffeef2 },
    bright_amber: { bright: true,  bg: 0xf0d488, amb: [0xfff8e0, 0.30], hemi: [0xe8eeff, 0x8a6a44, 0.84], dir: [0xffdca8, 1.05, [ 3.2, 6.2, 4.8]], fill: [0xdfe6ff, 0.42, [-3.2, 2.4, 4.0]], rim: [0xffb050, 0.65], glow: 0xfff4d8 },
    dark:         { bright: false, bg: 0x0c0d18, amb: [0x3a4466, 0.45], hemi: [0x7088c8, 0x3a2c3a, 0.62], dir: [0xfff0dc, 1.65, [ 4, 7, 4]],       fill: [0x8098ff, 0.62, [-2.5, 2.0, 5.2]], rim: [0x7a9aff, 1.05], glow: 0x40448a },
    eerie:        { bright: false, bg: 0x0a140e, amb: [0x34503e, 0.45], hemi: [0x8ac8a4, 0x2e2638, 0.62], dir: [0xe4fff0, 1.62, [ 2, 6, 4]],       fill: [0x9a80e0, 0.58, [-2.5, 2.0, 5.2]], rim: [0x9effc8, 1.0],  glow: 0x2c6a46 },
};

// Readability floor: enough ambient + key + fill that a near-black palette
// still shows its shape (dark green character on the dark green stage).
function _readable(p) {
    return {
        ...p,
        amb:  [p.amb[0],  Math.max(p.amb[1], 0.25)],
        hemi: [p.hemi[0], p.hemi[1], Math.max(p.hemi[2], p.bright ? 0.65 : 0.78)],
        dir:  [p.dir[0],  Math.max(p.dir[1], p.bright ? 1.02 : 1.15), p.dir[2]],
        fill: [p.fill[0], Math.max(p.fill[1], 0.34), p.fill[2]],
        rim:  [p.rim[0],  Math.max(p.rim[1], p.bright ? 0.62 : 0.75)],
    };
}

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

/**
 * Keep the depth haze just behind the character whatever the zoom: the
 * scenery fades softly into the backdrop, the character never does.
 * @param {any} scene
 * @param {number} [dist] camera → look-target distance (omit to keep the last one)
 */
export function setFogRange(scene, dist) {
    if (Number.isFinite(dist)) _camDist = dist;
    if (!scene?.fog) return;
    scene.fog.near = _camDist + 0.9;
    scene.fog.far  = _camDist + 7.5;
}

function _hex(n) { return `#${n.toString(16).padStart(6, '0')}`; }

// Gradient studio backdrop + matching fog colour
function _applyBackdrop(scene, p) {
    const bg  = _hex(p.bg);
    const top = p.bright ? mixColor(bg, '#bcd2f0', 0.22) : lighten(bg, 0.05);
    const mid = p.bright ? lighten(bg, 0.1) : mixColor(bg, _hex(p.glow), 0.25);
    const bottom = darken(bg, p.bright ? 0.05 : 0.02);
    scene.background = backdropGradientTex(top, mid, bottom);
    scene.fog = new THREE.Fog(new THREE.Color(mid), 8, 18);
    setFogRange(scene);
}

function _applyLightColors(p) {
    _lightAmb.color.setHex(p.amb[0]);    _lightAmb.intensity  = p.amb[1];
    if (_lightHemi && p.hemi) {
        _lightHemi.color.setHex(p.hemi[0]);
        _lightHemi.groundColor.setHex(p.hemi[1]);
        _lightHemi.intensity = p.hemi[2];
    }
    _lightDir.color.setHex(p.dir[0]);    _lightDir.intensity  = p.dir[1];  _lightDir.position.set(...p.dir[2]);
    _lightFill.color.setHex(p.fill[0]);  _lightFill.intensity = p.fill[1]; _lightFill.position.set(...p.fill[2]);
    if (_lightTop) { _lightTop.color.setHex(p.rim[0]); _lightTop.intensity = p.rim[1]; }
    // Fresnel rim (soft tiers): character edge glow tinted by the stage rim,
    // much fainter on scenery so the character is what separates
    const rimCol = mixColor(_hex(p.rim[0]), '#ffffff', 0.35);
    setRimLight('char',  rimCol, p.bright ? 0.26 : 0.34);
    setRimLight('scene', rimCol, p.bright ? 0.05 : 0.1);
}

function _stageKey(mode) {
    return _stageTone !== 'auto' && _STAGES[_stageTone]
        ? _stageTone
        : (_LIGHTING_TO_STAGE[mode] ?? 'bright_warm');
}

/**
 * Whether a spec lighting value resolves to a bright (pastel) stage under the
 * current stage-tone setting — the diorama softens itself to match.
 * @param {string} mode
 * @returns {boolean}
 */
export function stageIsBright(mode) {
    return Boolean(_STAGES[_stageKey(mode)]?.bright);
}

export function applyLighting(scene, mode) {
    if (!_lightAmb || !_lightDir || !_lightFill) return;
    _lastLighting = mode;
    const p = _readable(_STAGES[_stageKey(mode)]);
    if (scene) _applyBackdrop(scene, p);
    _applyLightColors(p);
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
        _glowBg.material.opacity = p.bright ? 0.34 : 0.85;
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
            color: 0x1a1008, opacity: 0.2, fog: false,
        }),
    );
    _shadowDisc.rotation.x = -Math.PI / 2;
    _shadowDisc.position.y = -0.892;
    scene.add(_shadowDisc);

    // Invisible shadow-catcher — receives the REAL cast shadow from the key
    // light on any stage (ShadowMaterial renders only the shadow)
    _shadowCatcher = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.ShadowMaterial({ opacity: 0.22 }),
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
