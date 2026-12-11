/**
 * @module codex-voxel
 * Three.js voxel character renderer for the Character Codex left page.
 * Requires Three.js at lib/three.module.js — drop the file there to enable.
 *
 * Accessories are objects: { type, color, size, position }
 * Tattoos are objects:     { location, color, pattern, size }
 * Lighting modes:          "standard" | "warm" | "cool" | "dramatic" | "eerie"
 * Backdrop:                array of 0-2 named or free-text scene elements
 */

import { EXT_PATH } from '../core/constants.js';
import { addVoxelHair, addVoxelFacialHair } from './codex-voxel-hair.js';
import { addVoxelWings, addVoxelProp } from './codex-voxel-wings.js';
import { addBeltWithBuckle, addOutfitShells, applyCharacterPose, buildDioramaBackdrop } from './codex-voxel-outfits.js';

let THREE = null;

const _CHAR_BASE_Y = -0.3;

let _renderer      = null;
let _scene         = null;
let _camera        = null;
let _charGroup     = null;
let _backdropGroup = null;
let _animId        = null;
let _autoSpin          = false;
let _charBaseY         = _CHAR_BASE_Y;
let _currentHeightScale = 1.0;
const _drag            = { active: false, lastX: 0 };
let _container     = null;
let _lightAmb      = null;
let _lightHemi     = null;
let _lightDir      = null;
let _lightFill     = null;
let _lightTop      = null;
let _glowDisc      = null;
let _shadowDisc    = null;
let _shadowCatcher = null;
let _toonGrad      = null;
let _glowBg        = null;
let _stageTone     = 'auto';   // 'auto' follows spec lighting; or a named stage
let _resizeObs     = null;
let _currentSpec   = null;
/** @type {any} */
let _lookTarget    = null;
/** @type {{ gridHelper: any, animatedMeshes: Array<{ mesh: any, baseY: number, phase: number }>, hasGroundPlate?: boolean }} */
const _stageRefs   = { gridHelper: null, animatedMeshes: [], hasGroundPlate: false };
// Limb & wing pivot groups — referenced by pose & idle animation in _loop
/** @type {{ armL: any, armR: any, legL: any, legR: any, wingL: any, wingR: any, headGroup: any }} */
let _limbs         = { armL: null, armR: null, legL: null, legR: null, wingL: null, wingR: null, headGroup: null };

// ─── Body landmark Y positions ────────────────────────────────────────────

const _Y = {
    HEAD:    2.65,
    HAIR:    3.17,
    CHEST:   1.4,
    HIP:     0.2,
    SHOE:   -0.46,
    COLLAR:  2.05,
    CUFF:    0.8,
};

// ─── Public API ───────────────────────────────────────────────────────────

export async function initVoxel(container, spec) {
    if (!THREE) THREE = await _loadThree();
    if (!THREE) { _showPlaceholder(container); return false; }

    _container = container;
    disposeVoxel();
    _container = container;

    _scene = new THREE.Scene();

    const w = container.offsetWidth  || 200;
    const h = container.offsetHeight || 200;

    // 50° FOV — poster/key-art framing, less wide-angle distortion than 65°
    _camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 100);
    _setCamera('front');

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
    _scene.add(_lightAmb);
    _scene.add(_lightHemi);
    _scene.add(_lightDir);
    _scene.add(_lightFill);
    _scene.add(_lightTop);

    _buildGlow();

    _renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    // 2× supersampling on top of device pixel ratio (capped 4×): render at
    // double resolution, browser downscales → crisp MC-Dungeons-style edges.
    // Canvas is small, so the fill-rate cost is negligible.
    _renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * 2, 4));
    if ('toneMapping' in _renderer && THREE.ACESFilmicToneMapping !== undefined) {
        _renderer.toneMapping = THREE.ACESFilmicToneMapping;
        _renderer.toneMappingExposure = 1.08;
    }
    // Real shadow mapping — self-shadowing carves the model's definition and
    // grounds it with a true contact shadow (the MC Dungeons render trick)
    _renderer.shadowMap.enabled = true;
    _renderer.shadowMap.type    = THREE.PCFSoftShadowMap;
    _lightDir.castShadow = true;
    _lightDir.shadow.mapSize.set(2048, 2048);
    _lightDir.shadow.bias = -0.0015;
    _lightDir.shadow.normalBias = 0.035;
    const shCam = _lightDir.shadow.camera;
    shCam.near = 1; shCam.far = 25;
    shCam.left = -7; shCam.right = 7; shCam.top = 9; shCam.bottom = -3;
    shCam.updateProjectionMatrix();
    _renderer.setSize(w, h);
    container.innerHTML = '';
    container.appendChild(_renderer.domElement);

    const activeSpec = spec ?? _defaultSpec();
    _currentSpec   = activeSpec;
    _charGroup     = _buildCharacter(activeSpec);
    _backdropGroup = buildDioramaBackdrop(activeSpec, _ctx(), _stageRefs);
    _scene.add(_charGroup);
    _scene.add(_backdropGroup);
    applyCharacterPose(_charGroup, _limbs, activeSpec, Date.now() * 0.001, _charBaseY);

    // After builds so stage visibility rules (grid/shadow) apply
    _applyLighting(activeSpec?.lighting ?? 'standard');

    _bindDrag(_renderer.domElement);

    _resizeObs?.disconnect();
    _resizeObs = new ResizeObserver(() => resizeVoxel());
    _resizeObs.observe(container);

    _loop();
    return true;
}

export function disposeVoxel() {
    if (_animId) cancelAnimationFrame(_animId);
    _animId = null;
    _resizeObs?.disconnect();
    _resizeObs = null;
    if (_renderer) {
        _renderer.domElement.remove();
        _renderer.dispose();
        _renderer = null;
    }
    if (_charGroup     && _scene) { _scene.remove(_charGroup);     _disposeGroup(_charGroup);     }
    if (_backdropGroup && _scene) { _scene.remove(_backdropGroup); _disposeGroup(_backdropGroup); }
    _charGroup     = null;
    _backdropGroup = null;
    _scene         = null;
    _camera        = null;
    _lightAmb   = null;
    _lightHemi  = null;
    _lightDir   = null;
    _lightFill  = null;
    _lightTop   = null;
    _charBaseY          = _CHAR_BASE_Y;
    _currentHeightScale = 1.0;
    _glowDisc      = null;
    _shadowDisc    = null;
    _shadowCatcher = null;
    _glowBg        = null;
    _currentSpec   = null;
    _lookTarget    = null;
    _stageRefs.gridHelper     = null;
    _stageRefs.animatedMeshes = [];
    _stageRefs.hasGroundPlate = false;
    _limbs = { armL: null, armR: null, legL: null, legR: null, wingL: null, wingR: null, headGroup: null };
    for (const tex of _texCache.values()) tex.dispose?.();
    _texCache.clear();
    _toonGrad?.dispose?.();
    _toonGrad = null;
    _autoSpin  = false;
}

export function setVoxelSpec(spec) {
    if (!_scene) return;
    const activeSpec = spec ?? _defaultSpec();
    _currentSpec   = activeSpec;
    if (_charGroup)     { _scene.remove(_charGroup);     _disposeGroup(_charGroup);     }
    if (_backdropGroup) { _scene.remove(_backdropGroup); _disposeGroup(_backdropGroup); }
    _charGroup     = _buildCharacter(activeSpec);
    _backdropGroup = buildDioramaBackdrop(activeSpec, _ctx(), _stageRefs);
    _scene.add(_charGroup);
    _scene.add(_backdropGroup);
    applyCharacterPose(_charGroup, _limbs, activeSpec, Date.now() * 0.001, _charBaseY);
    // After builds so stage visibility rules apply to the fresh grid
    _applyLighting(activeSpec?.lighting ?? 'standard');
}

export function setPose(pose) {
    if (!_currentSpec) return;
    _currentSpec = { ..._currentSpec, pose: pose || 'hero' };
    if (_charGroup) applyCharacterPose(_charGroup, _limbs, _currentSpec, Date.now() * 0.001, _charBaseY);
}

export function setView(type) { _setCamera(type); }

export function toggleSpin() {
    _autoSpin = !_autoSpin;
    return _autoSpin;
}

export function resizeVoxel() {
    if (!_renderer || !_camera || !_container) return;
    const w = _container.offsetWidth  || 200;
    const h = _container.offsetHeight || 200;
    _camera.aspect = w / h;
    _camera.updateProjectionMatrix();
    _renderer.setSize(w, h);
}

export function defaultSpec() { return _defaultSpec(); }

// ─── Camera presets ───────────────────────────────────────────────────────

function _setCamera(type) {
    if (!_camera) return;
    // Hero framing: slightly low 3/4 angle looking up at the character,
    // like Minecraft Dungeons cover art — never a flat straight-on mugshot.
    const fitBoost = Math.max(0, (_currentHeightScale - 1.1) * 4.5);
    const fitLookY = 1.1 + Math.max(0, (_currentHeightScale - 1.0) * 0.85);
    const targets = {
        front:    { pos: [2.4,  0.95, 5.4], look: [0, 1.35, 0] },  // hero 3/4 low angle (default)
        straight: { pos: [0,    1.3,  5.6], look: [0, 1.2,  0] },  // classic head-on
        quarter:  { pos: [-3.2, 1.5,  4.4], look: [0, 1.2,  0] },
        back:     { pos: [-1.5, 1.2, -5.6], look: [0, 1.3,  0] },
        fit:      { pos: [2.8 + fitBoost * 0.25, 1.2 + fitBoost * 0.22, 9.2 + fitBoost], look: [0, fitLookY, 0] },
    };
    const t = targets[type] ?? targets.front;
    _camera.position.set(...t.pos);
    _lookTarget = new THREE.Vector3(...t.look);
    _camera.lookAt(_lookTarget);
}

// ─── Render loop ──────────────────────────────────────────────────────────

function _loop() {
    _animId = requestAnimationFrame(_loop);
    const t = Date.now() * 0.001;
    if (_charGroup) {
        if (_autoSpin) _charGroup.rotation.y += 0.008;
        applyCharacterPose(_charGroup, _limbs, _currentSpec, t, _charBaseY);
    }
    for (const item of _stageRefs.animatedMeshes) {
        if (!item?.mesh) continue;
        item.mesh.position.y = item.baseY + Math.sin(t * 1.4 + item.phase) * 0.08;
        item.mesh.rotation.y += 0.01;
    }
    if (_renderer && _scene && _camera) _renderer.render(_scene, _camera);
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

export function setStageTone(tone) {
    _stageTone = tone ?? 'auto';
    if (_scene) _applyLighting(_lastLighting);
}

let _lastLighting = 'standard';

function _applyLighting(mode) {
    if (!_lightAmb || !_lightDir || !_lightFill) return;
    _lastLighting = mode;
    const key = _stageTone !== 'auto' && _STAGES[_stageTone]
        ? _stageTone
        : (_LIGHTING_TO_STAGE[mode] ?? 'bright_warm');
    const p = _STAGES[key];
    if (_scene) {
        _scene.background = new THREE.Color(p.bg);
        // Depth haze — pushes the backdrop away from the character like key art
        _scene.fog = new THREE.Fog(p.bg, 11, 26);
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
    if (_shadowCatcher) _shadowCatcher.visible = !_stageRefs.hasGroundPlate;
    if (_stageRefs.gridHelper) _stageRefs.gridHelper.visible = !p.bright;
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

function _buildGlow() {
    const tex = _radialTexture();
    const mat = () => new THREE.MeshBasicMaterial({
        map: tex, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, fog: false,
    });

    // Additive glow pool — dark stages only (sized inside 5.4x4.8 diorama slab)
    _glowDisc = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), mat());
    _glowDisc.rotation.x = -Math.PI / 2;
    _glowDisc.position.y = -0.895;
    _scene.add(_glowDisc);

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
    _scene.add(_shadowDisc);

    // Invisible shadow-catcher — receives the REAL cast shadow from the key
    // light on any stage (ShadowMaterial renders only the shadow)
    _shadowCatcher = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.ShadowMaterial({ opacity: 0.3 }),
    );
    _shadowCatcher.rotation.x = -Math.PI / 2;
    _shadowCatcher.position.y = -0.898;
    _shadowCatcher.receiveShadow = true;
    _scene.add(_shadowCatcher);

    // Radial gradient behind the character — lighter centre on bright stages,
    // coloured glow on dark ones (the studio-backdrop look from the refs)
    _glowBg = new THREE.Mesh(new THREE.PlaneGeometry(13, 10), mat());
    _glowBg.position.set(0, 1.6, -6.5);
    _scene.add(_glowBg);
}

// ─── Three.js loader ─────────────────────────────────────────────────────

async function _loadThree() {
    const localPath = `${EXT_PATH}/lib/three.module.min.js`;
    const cdnPath   = 'https://cdn.jsdelivr.net/npm/three@0.158.0/build/three.module.min.js';
    try {
        // Vendored min build — gitignored, present locally via deploy;
        // fresh git installs fall through to the CDN below
        return await import(localPath);
    } catch {
        try {
            return await import(cdnPath);
        } catch {
            return null;
        }
    }
}

function _showPlaceholder(container) {
    container.innerHTML = `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#333;font-size:10px;text-align:center;padding:8px;box-sizing:border-box;">Place three.module.js in lib/ to enable 3D voxel</div>`;
}

// ─── Scene helpers ────────────────────────────────────────────────────────

function _disposeGroup(group) {
    group.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else if (obj.material)           obj.material.dispose();
    });
}

// Smooth 32-stop S-curve warm cel gradient with crisp rim-highlight top stop
function _toonGradient() {
    if (_toonGrad) return _toonGrad;
    const data = new Uint8Array([
        104, 107, 111, 116, 122, 129, 137, 146,
        155, 164, 173, 182, 190, 198, 205, 212,
        218, 224, 229, 234, 238, 241, 244, 246,
        248, 250, 251, 252, 253, 254, 255, 255,
    ]);
    _toonGrad = new THREE.DataTexture(data, 32, 1, THREE.RedFormat);
    _toonGrad.minFilter = THREE.LinearFilter;
    _toonGrad.magFilter = THREE.LinearFilter;
    _toonGrad.generateMipmaps = false;
    _toonGrad.wrapS = THREE.ClampToEdgeWrapping;
    _toonGrad.wrapT = THREE.ClampToEdgeWrapping;
    _toonGrad.needsUpdate = true;
    return _toonGrad;
}

// Soft 64x64 painterly gradient (+4% warm top highlight -> -6% bottom AO + #efefef 1px outer bevel rim)
function _edgeTex() {
    const key = '__edge_bevel__';
    if (_texCache.has(key)) return _texCache.get(key);
    const size = 64;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0,   '#ffffff');
    grad.addColorStop(0.42, '#fcfbfa');
    grad.addColorStop(1,   '#f0efec');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#efefef';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
    const tex = new THREE.CanvasTexture(cv);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    _texCache.set(key, tex);
    return tex;
}

// ─── Pixel-texture system ("fake voxel") ──────────────────────────────────
// Surface detail is PAINTED onto box faces as pixel art (the Minecraft-skin
// technique) instead of built from micro-boxes. One box + a 16px noise
// texture reads as many voxels; faces/patterns/cuffs are pixels, not meshes.

const _texCache = new Map();

function _pixelNoiseCanvas(base, size, seedKey, opts = {}) {
    const { patch = 2, amp = 0.028, coverage = 0.24 } = opts;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    // Soft patchwork shading — sparse 2px patches at ~3% tone shift, like the
    // reference renders. NOT per-pixel salt-and-pepper (reads as sand).
    const rnd = _seededRnd(`${base}|${seedKey}`);
    for (let px = 0; px < size; px += patch) {
        for (let py = 0; py < size; py += patch) {
            const r = rnd();
            if (r < 1 - coverage) continue;
            ctx.fillStyle = r > 1 - coverage / 2 ? _lighten(base, amp) : _darken(base, amp);
            ctx.fillRect(px, py, patch, patch);
        }
    }
    return { cv, ctx };
}

function _canvasToTexture(cv) {
    const tex = new THREE.CanvasTexture(cv);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

// Flat base + optional horizontal bands [{from,to,color}] in 0..1 of height
// from the top (cuffs, hems, collars are painted bands, not shells).
// SKIN IS ALWAYS FLAT — no grain. Pass noiseOpts only for clothing, and only
// as large soft blocks (see _CLOTH_NOISE).
function _skinTexture(base, bands, seedKey, noiseOpts) {
    const key = `skin|${base}|${JSON.stringify(bands ?? [])}|${seedKey ?? ''}`;
    if (_texCache.has(key)) return _texCache.get(key);
    const size = 16;
    const { cv, ctx } = _pixelNoiseCanvas(base, size, key, noiseOpts ?? { coverage: 0 });
    (bands ?? []).forEach(b => {
        const y0 = Math.round(b.from * size), y1 = Math.round(b.to * size);
        ctx.fillStyle = b.color;
        ctx.fillRect(0, y0, size, y1 - y0);
    });
    const tex = _canvasToTexture(cv);
    _texCache.set(key, tex);
    return tex;
}

// Clothing-only shading: large 6px blocks, ~2% tone, sparse — reads as soft
// fabric shading, never as grain
const _CLOTH_NOISE = { patch: 6, amp: 0.02, coverage: 0.14 };

// Shirt texture: noise + painted collar/hem bands + optional plaid/stripes/
// checker pattern — patterns are pixels now, so they work at EVERY tier and
// can never clip or z-fight
function _paintShirtPattern(ctx, size, c) {
    const pat = (c.shirt_pattern ?? '').toLowerCase();
    if (!pat || pat === 'none') return;
    const pc  = c.pattern_color || _lighten(c.shirt, 0.25);
    const pcD = _darken(pc, 0.12);
    if (pat === 'checker') {
        const cell = size / 4;
        for (let i = 0; i < 4; i++) {
            for (let j = 0; j < 4; j++) {
                if ((i + j) % 2 === 0) continue;
                ctx.fillStyle = pc;
                ctx.fillRect(i * cell, j * cell, cell, cell);
            }
        }
    } else if (pat === 'stripes') {
        ctx.fillStyle = pc;
        [0.2, 0.5, 0.8].forEach(f => ctx.fillRect(0, Math.round(f * size) - 1, size, 3));
    } else if (pat === 'plaid') {
        ctx.fillStyle = pc;
        [0.18, 0.5, 0.82].forEach(f => ctx.fillRect(Math.round(f * size) - 1, 0, 2, size));
        ctx.fillStyle = pcD;
        [0.25, 0.55, 0.85].forEach(f => ctx.fillRect(0, Math.round(f * size) - 1, size, 2));
    }
}

function _shirtTexture(c, tier = 'high', includeTrim = true) {
    const usePattern = tier !== 'minimum';
    const patKey = usePattern ? `${c.shirt_pattern ?? ''}|${c.pattern_color ?? ''}` : '';
    const key = `shirt|${c.shirt}|${patKey}|${includeTrim ? 'trim' : 'body'}`;
    if (_texCache.has(key)) return _texCache.get(key);
    const size = 24;
    const { cv, ctx } = _pixelNoiseCanvas(c.shirt, size, key, _CLOTH_NOISE);
    if (usePattern) _paintShirtPattern(ctx, size, c);
    if (includeTrim) {
        // Collar (top rows) + hem (bottom rows) painted only on full-height torso
        ctx.fillStyle = _lighten(c.shirt, 0.18);
        ctx.fillRect(0, 0, size, 2);
        ctx.fillStyle = _darken(c.shirt, 0.1);
        ctx.fillRect(0, size - 2, size, 2);
    }
    const tex = _canvasToTexture(cv);
    _texCache.set(key, tex);
    return tex;
}

const _EXPRESSIONS = ['smirk', 'grin', 'determined', 'cheerful', 'fierce', 'stoic', 'curious', 'wink'];
const _EXPRESSION_ALIASES = {
    happy: 'cheerful', smile: 'cheerful', smiling: 'cheerful', joy: 'cheerful',
    laugh: 'grin', laughing: 'grin', toothy: 'grin', beaming: 'grin',
    angry: 'fierce', scowl: 'fierce', furious: 'fierce', snarl: 'fierce',
    serious: 'stoic', neutral: 'stoic', calm: 'stoic', stern: 'stoic',
    confident: 'smirk', cocky: 'smirk', sly: 'smirk',
    focused: 'determined', resolute: 'determined', intense: 'determined',
    surprised: 'curious', puzzled: 'curious', inquisitive: 'curious',
    playful: 'wink', winking: 'wink', cheeky: 'wink',
};

function _resolveExpression(spec, colors, template) {
    const raw = String(spec?.expression ?? colors?.expression ?? '').toLowerCase().trim();
    if (_EXPRESSIONS.includes(raw)) return raw;
    if (_EXPRESSION_ALIASES[raw]) return _EXPRESSION_ALIASES[raw];
    const seed = String(spec?.seed ?? spec?.name ?? `${colors?.skin ?? ''}|${colors?.hair ?? ''}|${colors?.eye ?? ''}|${template}`);
    const rnd = _seededRnd(`expr|${seed}`);
    return _EXPRESSIONS[Math.floor(rnd() * _EXPRESSIONS.length)];
}

function _paintOneEye(px, eyeX, c, opts) {
    const { closed, innerBias } = opts;
    const lashCol = _darken(c.skin, 0.42);
    if (closed) {
        // Joyful curved wink crescent arch
        px(eyeX + 1.0, 12.2, 5.0, 1.1, lashCol);
        px(eyeX + 0.2, 13.0, 1.5, 1.0, lashCol);
        px(eyeX + 5.3, 13.0, 1.5, 1.0, lashCol);
        px(eyeX + 1.8, 11.7, 3.4, 0.6, _darken(lashCol, 0.1));
        return;
    }
    const irisX = innerBias > 0 ? eyeX + 2 : eyeX + 1;
    const irisDark = _darken(c.eye, 0.16);
    const irisBright = _lighten(c.eye, 0.16);
    const irisGlow = _lighten(c.eye, 0.28);

    px(eyeX, 10.5, 7, 1, lashCol);
    px(eyeX, 11, 7, 5, '#faf7f0');
    px(irisX, 11, 4, 2.5, irisDark);
    px(irisX, 13.5, 4, 2.5, irisBright);
    px(irisX + 0.5, 15, 3, 1, irisGlow);
    px(irisX + 1, 12, 2, 3, '#141016');
    // Bright specular catchlights — signature MC Dungeons life-sparkle
    px(irisX + 0.5, 11.5, 1, 1, '#ffffff');
    px(irisX + 2.5, 14.5, 0.5, 0.5, '#ffffff');
}

function _paintFaceMouth(px, c, expression) {
    const lip = '#3e1e16';
    const crease = _darken(c.skin, 0.18);
    if (expression === 'grin') {
        // Wide joyful toothy laugh — full-width teeth without dark [ ] side brackets
        px(10.5, 23.5, 11, 3.2, '#481c18');
        px(10.5, 23.5, 11, 1.6, '#fcf8f0');
        px(13.0, 25.1, 6, 1.4, '#d45a62');
        px(9.5, 23.0, 1.2, 1.0, crease);
        px(21.3, 23.0, 1.2, 1.0, crease);
        px(11.5, 26.6, 9, 0.6, _darken(c.skin, 0.14));
        return;
    }
    if (expression === 'cheerful') {
        // Sweet warm crescent smile — no giant tooth block
        px(12.5, 24.8, 7, 1.0, lip);
        px(11.0, 24.0, 2.0, 1.0, lip);
        px(19.0, 24.0, 2.0, 1.0, lip);
        px(10.2, 23.3, 1.1, 0.8, crease);
        px(20.7, 23.3, 1.1, 0.8, crease);
        px(13.5, 26.0, 5, 0.6, _darken(c.skin, 0.10));
        return;
    }
    if (expression === 'wink') {
        px(11.5, 23.8, 9, 2.3, '#421a16');
        px(11.5, 23.8, 9, 1.4, '#fcf8f0');
        px(20.5, 23.0, 1.4, 1.0, crease);
        px(10.3, 23.5, 1.1, 0.8, crease);
        return;
    }
    if (expression === 'fierce') {
        // Snarling bared teeth + prominent pointed fangs
        px(10.5, 23.5, 11, 3.0, '#2e1210');
        px(10.5, 23.5, 11, 1.2, '#f5efe4');
        px(11.5, 25.3, 9, 1.1, '#eae3d6');
        px(11.5, 23.5, 1.4, 2.2, '#fffbf2');
        px(19.1, 23.5, 1.4, 2.2, '#fffbf2');
        px(14.5, 24.5, 0.6, 1.1, '#2e1210');
        px(17.0, 24.5, 0.6, 1.1, '#2e1210');
        px(9.5, 25.2, 1.5, 1, '#2e1210');
        px(21.0, 25.2, 1.5, 1, '#2e1210');
        return;
    }
    if (expression === 'smirk') {
        px(12, 24.5, 5, 1, lip);
        px(16.5, 24, 3, 1, lip);
        px(19, 23.5, 1.5, 1, lip);
        px(17.5, 24, 1, 0.5, '#f6efe4');
        return;
    }
    if (expression === 'determined') {
        px(12.5, 24.5, 6, 1, lip);
        px(18, 24, 1.5, 1, lip);
        px(13.5, 25.5, 4, 0.5, _darken(c.skin, 0.10));
        return;
    }
    if (expression === 'curious') {
        px(14.5, 23.5, 3, 2.5, lip);
        px(15, 24, 2, 1.5, '#682c26');
        return;
    }
    px(12.5, 24.5, 7, 1, lip);
    px(13.5, 25.5, 5, 0.5, _darken(c.skin, 0.10));
}

function _paintRaccoonMask(px) {
    // White cheeks, muzzle bridge & light brow arches framing classic dark bandit mask (y = 2.66..2.84)
    px(1, 17, 11, 5.5, '#eef2f6');
    px(20, 17, 11, 5.5, '#eef2f6');
    px(12.5, 14, 7, 7, '#eef2f6');
    px(4, 8, 8.5, 1.8, '#eef2f6');
    px(19.5, 8, 8.5, 1.8, '#eef2f6');
    px(2.5, 10, 10.5, 6.8, '#22242c');
    px(19, 10, 10.5, 6.8, '#22242c');
    px(0.5, 11.5, 2.5, 4.5, '#22242c');
    px(29, 11.5, 2.5, 4.5, '#22242c');
}

function _paintStubble(px, c) {
    const hairCol = _hairColor(c);
    const stubA = _mixColor(c.skin, hairCol, 0.30);
    const stubB = _mixColor(c.skin, hairCol, 0.18);
    px(4.5, 27, 23, 4.5, stubB);
    px(2.5, 22, 3, 7, stubB);
    px(26.5, 22, 3, 7, stubB);
    for (let gx = 3; gx <= 28; gx += 1.5) {
        for (let gy = 23; gy <= 31; gy += 1.5) {
            const inSide = gx < 6 || gx > 25.5;
            const inChin = gy >= 27.5 && gx >= 6 && gx <= 25.5;
            if (!inSide && !inChin) continue;
            const hash = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1;
            if (hash > 0.42) px(gx, gy, 0.9, 0.9, stubA);
        }
    }
    for (let gx = 12; gx <= 19.5; gx += 1.5) {
        px(gx, 22.2, 0.9, 0.7, stubB);
    }
}

function _paintFaceHairline(px, c, opts, hairCol) {
    const hairStyle = (c.hair_style ?? 'short').toLowerCase();
    if (hairStyle === 'bald') return;
    if (opts.banditMask && hairStyle !== 'hooded') {
        px(0, 0, 32, 4, _darken(c.skin, 0.14));
        return;
    }
    if (opts.hasMane && hairStyle !== 'hooded') {
        px(0, 0, 32, 4, hairCol);
        return;
    }
    px(0, 0, 32, 6, hairCol);
    px(2, 6, 5, 2, hairCol);
    px(13, 6, 4, 1, hairCol);
    px(24, 6, 6, 2, hairCol);
}

// 64×64 expressive face texture (px helper scales 2× from 32-grid landmarks).
// Muzzled variants skip 2D nose/mouth (carried by the 2-tier 3D muzzle).
function _faceTexture(c, template, expression = 'smirk') {
    const expr = _EXPRESSIONS.includes(expression) ? expression : 'smirk';
    const species = String(c.species ?? '').toLowerCase().trim();
    const facial = String(c.facial_hair ?? '').toLowerCase().trim();
    const banditMask = Boolean(c.bandit_mask ?? (species === 'raccoon'));
    const hasMane = Boolean(c.mane ?? (species === 'lion'));
    const hasMuzzle = c.muzzle !== undefined ? Boolean(c.muzzle) : (template === 'anthro_biped');
    const key = `face64|${c.skin}|${c.eye}|${c.hair}|${c.hair_style ?? ''}|${facial}|${species}|${banditMask}|${hasMane}|${hasMuzzle}|${template}|${expr}`;
    if (_texCache.has(key)) return _texCache.get(key);
    const size = 64;
    const { cv, ctx } = _pixelNoiseCanvas(c.skin, size, key, { coverage: 0 });
    const px = (x, y, w, h, col) => {
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(x * 2), Math.round(y * 2), Math.max(1, Math.round(w * 2)), Math.max(1, Math.round(h * 2)));
    };

    const hairCol = _hairColor(c);
    _paintFaceHairline(px, c, { banditMask, hasMane }, hairCol);

    if (banditMask) _paintRaccoonMask(px);

    // Subtle brow backing behind 3D eyebrow blocks
    const browY = expr === 'fierce' ? 8.5 : 8;
    const browBackCol = banditMask ? '#eef2f6' : hairCol;
    px(6, expr === 'curious' ? 7 : browY, 7, 1.5, browBackCol);
    px(19, browY, 7, 1.5, browBackCol);

    // Expressive eyes with 2-tone iris, upper lashes, and specular highlights
    _paintOneEye(px, 6, c, { closed: false, innerBias: 1 });
    _paintOneEye(px, 19, c, { closed: expr === 'wink', innerBias: -1 });

    // Soft rose/warm cheek blush (skip on masked characters)
    if (!banditMask) {
        let blushAmt = 0.25;
        if (expr === 'fierce' || expr === 'stoic') blushAmt = 0.12;
        if (species === 'orc') blushAmt = 0.08;
        const blushCol = _mixColor(c.skin, '#e86870', blushAmt);
        px(4.5, 16.5, 4, 1.5, blushCol);
        px(23.5, 16.5, 4, 1.5, blushCol);
    }

    if (!hasMuzzle) {
        px(14.5, 16.5, 3, 4, _darken(c.skin, 0.06));
        px(15, 17, 2, 2.5, _lighten(c.skin, 0.04));
        px(14.5, 20, 0.5, 0.5, _darken(c.skin, 0.16));
        px(17, 20, 0.5, 0.5, _darken(c.skin, 0.16));
        if (facial === 'stubble') _paintStubble(px, c);
        _paintFaceMouth(px, c, expr);
    }

    const tex = _canvasToTexture(cv);
    _texCache.set(key, tex);
    return tex;
}

function _toonMat(opts) {
    return new THREE.MeshToonMaterial({ gradientMap: _toonGradient(), ...opts });
}

// Blend each box vertex normal gently toward its corner sign so GPU shading wraps
// smoothly across faces and catches subtle beveled rim highlights without extra triangles.
function _smoothBevelBoxGeo(w, h, d) {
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
function _texBox(w, h, d, tex, x, y, z) {
    const mesh = new THREE.Mesh(_smoothBevelBoxGeo(w, h, d), _toonMat({ map: tex }));
    mesh.castShadow    = true;
    mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
    return mesh;
}

function _rotBox(mesh, rot) {
    if (rot) mesh.rotation.set(rot[0] ?? 0, rot[1] ?? 0, rot[2] ?? 0);
    return mesh;
}

function _box(w, h, d, color, x, y, z) {
    const mesh = new THREE.Mesh(
        _smoothBevelBoxGeo(w, h, d),
        new THREE.MeshToonMaterial({
            color:       new THREE.Color(color),
            map:         _edgeTex(),
            gradientMap: _toonGradient(),
        })
    );
    mesh.castShadow    = true;
    mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
    return mesh;
}

function _noShadowBox(w, h, d, color, x, y, z) {
    const mesh = _box(w, h, d, color, x, y, z);
    mesh.castShadow = false;
    return mesh;
}

// Same-color batch: specs are [w, h, d, x, y, z, rot?]
function _boxes(group, color, specs) {
    specs.forEach(([w, h, d, x, y, z, rot]) => group.add(_rotBox(_box(w, h, d, color, x, y, z), rot)));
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
function _glowBox(w, h, d, color, x, y, ...rest) {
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

function _ctx() {
    return {
        THREE,
        box:          _box,
        noShadowBox:  _noShadowBox,
        rotBox:       _rotBox,
        boxes:        _boxes,
        glowBox:      _glowBox,
        toonGradient: _toonGradient,
        lighten:      _lighten,
        darken:       _darken,
        mixColor:     _mixColor,
        seededRnd:    _seededRnd,
        Y:            _Y,
        headW:        _bodyScale?.headW ?? 1,
        headH:        _bodyScale?.headH ?? 1,
    };
}

// Deterministic PRNG (mulberry32) — same seed = same hair every rerender,
// so a character's look is stable across sessions
function _seededRnd(str) {
    let h = 1779033703;
    for (let i = 0; i < str.length; i++) {
        h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
        h = (h << 13) | (h >>> 19);
    }
    return function () {
        h = Math.imul(h ^ (h >>> 16), 2246822507);
        h = Math.imul(h ^ (h >>> 13), 3266489909);
        h ^= h >>> 16;
        return (h >>> 0) / 4294967296;
    };
}


// ─── Accessory object helpers ─────────────────────────────────────────────

function _accType(a)      { return typeof a === 'string' ? a : (a?.type ?? ''); }
function _accColor(a, fb) { return typeof a === 'string' ? fb : (a?.color || fb); }
function _accScale(a) {
    if (typeof a === 'string') return 1;
    return ({ small: 0.72, medium: 1, large: 1.35 })[a?.size] ?? 1;
}

// ─── Curated 6-archetype showcase roster ──────────────────────────────────

const _SHOWCASE_ARCHETYPES = [
    {
        name:           'Casual Streetwear Explorer',
        template:       'humanoid',
        tier:           'high',
        build:          'medium',
        shoulder_width: 'normal',
        proportion:     'standard',
        pose:           'relaxed',
        expression:     'smirk',
        colors: {
            skin:          '#eab580',
            hair:          '#4a3020',
            hair_style:    'messy',
            facial_hair:   '',
            eye:           '#3c8ee8',
            shirt:         '#357a8a',
            shirt_pattern: '',
            pattern_color: '#d8b040',
            outfit_style:  'hoodie',
            pants:         '#5a5640',
            shoes:         '#c83c3c',
            shoes_style:   'sneakers',
            accent:        '#f0b23a',
        },
        tattoos:     [],
        accessories: [
            { type: 'lantern', color: '#e69d2c', size: 'medium', position: 'left_hand' },
        ],
        zones:    {},
        lighting: 'standard',
        backdrop: ['forest'],
    },
    {
        name:           'Orc Berserker',
        template:       'monster',
        species:        'orc',
        tier:           'high',
        build:          'muscular',
        shoulder_width: 'heroic',
        proportion:     'standard',
        pose:           'action',
        expression:     'fierce',
        colors: {
            skin:          '#52943a',
            hair:          '#28201c',
            hair_style:    'mohawk',
            facial_hair:   '',
            eye:           '#e86828',
            shirt:         '#5e3424',
            shirt_pattern: '',
            pattern_color: '#d8a438',
            outfit_style:  'tunic',
            pants:         '#3a342c',
            shoes:         '#2e2014',
            shoes_style:   'boots',
            accent:        '#d84830',
        },
        tattoos:     [],
        accessories: [
            { type: 'shoulder_pad', color: '#645c54', size: 'medium' },
            { type: 'belt',         color: '#4a2a12', size: 'medium' },
            { type: 'battleaxe',    color: '#e85830', size: 'medium', position: 'right_hand' },
        ],
        zones:    {},
        lighting: 'dramatic',
        backdrop: ['dungeon'],
    },
    {
        name:           'Golden Lion Paladin',
        template:       'anthro_biped',
        species:        'lion',
        tier:           'high',
        build:          'muscular',
        shoulder_width: 'wide',
        proportion:     'standard',
        pose:           'hero',
        expression:     'determined',
        colors: {
            skin:          '#df9b3c',
            hair:          '#6e2e10',
            hair_style:    'short',
            facial_hair:   '',
            eye:           '#f0a028',
            shirt:         '#a82c24',
            shirt_pattern: '',
            pattern_color: '#f0c040',
            outfit_style:  'armor',
            armor:         '#d4ac44',
            pants:         '#463628',
            shoes:         '#c88832',
            shoes_style:   'paws',
            accent:        '#f0c040',
        },
        tattoos:     [],
        accessories: [
            { type: 'belt',   color: '#4e2c14', size: 'medium' },
            { type: 'tail',   style: 'lion',    color: '#df9b3c', size: 'large' },
            { type: 'sword',  color: '#f0c040', size: 'medium', position: 'right_hand' },
            { type: 'shield', color: '#c83830', size: 'medium', position: 'left_hand' },
        ],
        zones: {
            belly:     '#f4d28a',
            face_mask: '#ebb65e',
            ear_inner: '#f2b890',
        },
        lighting: 'warm',
        backdrop: ['castle'],
    },
    {
        name:           'Raccoon Street Rogue',
        template:       'anthro_biped',
        species:        'raccoon',
        tier:           'high',
        build:          'slim',
        shoulder_width: 'normal',
        proportion:     'standard',
        pose:           'action',
        expression:     'smirk',
        colors: {
            skin:          '#747c88',
            hair:          '#3a3e48',
            hair_style:    'bald',
            facial_hair:   '',
            eye:           '#38d090',
            shirt:         '#3b4c68',
            shirt_pattern: '',
            pattern_color: '#e89828',
            outfit_style:  'hoodie',
            pants:         '#2c303a',
            shoes:         '#2a7a78',
            shoes_style:   'sneakers',
            accent:        '#38d8c8',
        },
        tattoos:     [],
        accessories: [
            { type: 'tail',    style: 'ringed', color: '#747c88', size: 'large' },
            { type: 'dagger',  color: '#38d8c8', size: 'medium', position: 'right_hand' },
            { type: 'lantern', color: '#e89828', size: 'medium', position: 'left_hand' },
        ],
        zones: {
            belly:     '#d8dce2',
            face_mask: '#d8dce4',
            ear_inner: '#3a3e48',
        },
        lighting: 'cool',
        backdrop: ['city neon'],
    },
    {
        name:           'Woodland Bearded Adventurer',
        template:       'humanoid',
        tier:           'high',
        build:          'stocky',
        shoulder_width: 'normal',
        proportion:     'standard',
        pose:           'hero',
        expression:     'cheerful',
        colors: {
            skin:          '#eab580',
            hair:          '#7a4622',
            hair_style:    'curly',
            facial_hair:   'full_beard',
            eye:           '#3ca858',
            shirt:         '#2a8a88',
            shirt_pattern: '',
            pattern_color: '#d8b040',
            outfit_style:  'open_jacket',
            jacket:        '#6e4726',
            pants:         '#4b4238',
            shoes:         '#3e2412',
            shoes_style:   'boots',
            accent:        '#eab830',
        },
        tattoos:     [],
        accessories: [
            { type: 'glasses', color: '#24242c', size: 'medium' },
            { type: 'scarf',   color: '#eab830', size: 'medium' },
            { type: 'belt',    color: '#4a2a12', size: 'medium' },
            { type: 'lantern', color: '#e69d2c', size: 'medium', position: 'left_hand' },
        ],
        zones:    {},
        lighting: 'warm',
        backdrop: ['autumn'],
    },
    {
        name:           'Valkyrie Elf Mage',
        template:       'humanoid',
        species:        'elf',
        tier:           'high',
        build:          'slim',
        shoulder_width: 'narrow',
        proportion:     'standard',
        pose:           'floating',
        expression:     'cheerful',
        colors: {
            skin:          '#f5c69c',
            hair:          '#e6b84c',
            hair_style:    'long',
            facial_hair:   '',
            eye:           '#58c8f0',
            shirt:         '#eaf0fa',
            shirt_pattern: '',
            pattern_color: '#e6b840',
            outfit_style:  'tunic',
            pants:         '#4e6ca8',
            shoes:         '#d6b248',
            shoes_style:   'boots',
            accent:        '#f0c248',
        },
        tattoos:     [],
        accessories: [
            { type: 'wings', style: 'angel',    color: '#faf4e6', size: 'large' },
            { type: 'wings', style: 'valkyrie', color: '#f5d268', size: 'medium', position: 'head_top' },
            { type: 'crown', color: '#f0c040',  size: 'medium' },
            { type: 'belt',  color: '#8c6424',  size: 'small' },
            { type: 'staff', color: '#5cc8ff',  size: 'medium', position: 'right_hand' },
        ],
        zones:    {},
        lighting: 'cool',
        backdrop: ['clouds', 'magic'],
    },
];

const _RAND_POSES = ['hero', 'action', 'floating', 'relaxed'];
const _RAND_BUILDS = ['skinny', 'slim', 'medium', 'muscular', 'stocky', 'fat'];
const _RAND_SHOULDERS = ['narrow', 'normal', 'wide', 'heroic'];
const _RAND_HEIGHTS = [0.86, 0.92, 1.0, 1.0, 1.08, 1.15];
const _RAND_HAIR_STYLES = ['messy', 'fade', 'bangs', 'long', 'short', 'spiky', 'curly', 'mohawk', 'ponytail', 'braids', 'hooded'];
const _RAND_LIGHTING = ['standard', 'warm', 'cool', 'dramatic', 'eerie'];
const _RAND_ACCENTS = ['#d8a438', '#e84855', '#3bc4a8', '#5299e8', '#e88a28', '#a064e8', '#48b860'];
const _RAND_HUMAN_SKINS = ['#f5c69c', '#eab580', '#d09058', '#a46438', '#683c20'];
const _RAND_EYES = ['#3ca858', '#38b6ff', '#e8a028', '#a858e8', '#e84855', '#40d0c0'];
const _RAND_HAIR_COLS = ['#241c18', '#5a361c', '#8c4e24', '#d89a38', '#c84228', '#eae6dc', '#4a5898'];

let _randCounter   = 0;
let _lastRandomIdx = -1;

function _cloneSpec(spec) {
    const base = spec ?? _SHOWCASE_ARCHETYPES[0];
    const defColors = _SHOWCASE_ARCHETYPES[0].colors;
    return {
        ...base,
        colors:      { ...defColors, ...(base.colors ?? {}) },
        tattoos:     Array.isArray(base.tattoos)     ? base.tattoos.map(t => ({ ...t })) : [],
        accessories: Array.isArray(base.accessories) ? base.accessories.map(a => (typeof a === 'string' ? a : { ...a })) : [],
        zones:       { ...(base.zones ?? {}) },
        backdrop:    Array.isArray(base.backdrop)    ? [...base.backdrop] : [],
    };
}

function _defaultSpec() {
    return _cloneSpec(_SHOWCASE_ARCHETYPES[0]);
}

function _pickNonRepeatingArchetype(rnd) {
    let idx = Math.floor(rnd() * _SHOWCASE_ARCHETYPES.length);
    if (idx === _lastRandomIdx) {
        const step = 1 + Math.floor(rnd() * (_SHOWCASE_ARCHETYPES.length - 1));
        idx = (idx + step) % _SHOWCASE_ARCHETYPES.length;
    }
    _lastRandomIdx = idx;
    return idx;
}

function _randomizeBelt(out, rnd) {
    const outfit = String(out.colors?.outfit_style ?? '').toLowerCase();
    const isHoodie = outfit === 'hoodie';
    const isAdventurer = /armor|knight|open_jacket|coat|suspenders/.test(outfit);
    const beltChance = isAdventurer ? 0.75 : 0.4;
    const keepBelt = !isHoodie && rnd() < beltChance;
    const hasBelt = out.accessories.some(a => _accType(a).toLowerCase() === 'belt');
    if (!keepBelt) {
        out.accessories = out.accessories.filter(a => _accType(a).toLowerCase() !== 'belt');
    } else if (!hasBelt) {
        out.accessories.push({ type: 'belt', color: '#4a2a12', size: 'medium' });
    }
}

function _randomizeSpeciesColors(out, rnd) {
    const sp = String(out.species ?? '').toLowerCase();
    if (sp === 'orc') {
        out.colors.skin = rnd() < 0.5 ? '#52943a' : '#c23e2c';
        return;
    }
    if (sp === 'lion') {
        const skins = ['#df9b3c', '#e6ad4e', '#c87e2c', '#eae0cc'];
        out.colors.skin = skins[Math.floor(rnd() * skins.length)];
        return;
    }
    if (sp === 'raccoon') {
        const skins = ['#747c88', '#68707c', '#888c94'];
        out.colors.skin = skins[Math.floor(rnd() * skins.length)];
        return;
    }
    if (out.template === 'humanoid') {
        out.colors.skin = _RAND_HUMAN_SKINS[Math.floor(rnd() * _RAND_HUMAN_SKINS.length)];
        out.colors.hair = _RAND_HAIR_COLS[Math.floor(rnd() * _RAND_HAIR_COLS.length)];
    }
}

function _randomizeSilhouetteAxes(out, rnd) {
    out.build = _RAND_BUILDS[Math.floor(rnd() * _RAND_BUILDS.length)];
    out.shoulder_width = _RAND_SHOULDERS[Math.floor(rnd() * _RAND_SHOULDERS.length)];
    out.height_scale = _RAND_HEIGHTS[Math.floor(rnd() * _RAND_HEIGHTS.length)];

    if (out.build !== 'skinny' && rnd() < 0.3) {
        out.belly = Number((0.06 + rnd() * 0.16).toFixed(2));
    }
    if (out.species !== 'lion' && out.species !== 'raccoon') {
        out.colors.hair_style = _RAND_HAIR_STYLES[Math.floor(rnd() * _RAND_HAIR_STYLES.length)];
    } else if (rnd() < 0.18) {
        out.colors.hair_style = 'hooded';
    }
    if (out.template === 'humanoid') {
        const outfits = ['', 'hoodie', 'open_jacket', 'tunic', 'armor', 'coat'];
        if (rnd() < 0.45) out.colors.outfit_style = outfits[Math.floor(rnd() * outfits.length)];
        const beards = ['', '', '', 'stubble', 'goatee', 'beard', 'full_beard'];
        out.colors.facial_hair = beards[Math.floor(rnd() * beards.length)];
    }
}

export function randomizeSpec(seed) {
    const hasSeed = seed !== undefined && seed !== null && String(seed) !== '';
    let seedStr;
    if (hasSeed) {
        seedStr = String(seed);
    } else {
        _randCounter += 1;
        seedStr = `rand:${Date.now()}:${_randCounter}:${Math.random()}`;
    }
    const rnd = _seededRnd(seedStr);
    const idx = _pickNonRepeatingArchetype(rnd);

    const out = _cloneSpec(_SHOWCASE_ARCHETYPES[idx]);
    out.seed = seedStr;
    out.expression = _EXPRESSIONS[Math.floor(rnd() * _EXPRESSIONS.length)];
    out.pose = _RAND_POSES[Math.floor(rnd() * _RAND_POSES.length)];
    out.lighting = _RAND_LIGHTING[Math.floor(rnd() * _RAND_LIGHTING.length)];

    _randomizeSilhouetteAxes(out, rnd);
    _randomizeSpeciesColors(out, rnd);

    const newAccent = _RAND_ACCENTS[Math.floor(rnd() * _RAND_ACCENTS.length)];
    out.colors.accent = newAccent;
    out.colors.hood = newAccent;
    out.colors.eye = _RAND_EYES[Math.floor(rnd() * _RAND_EYES.length)];
    out.colors.shirt = _mixColor(out.colors.shirt, newAccent, 0.25);
    if (out.species !== 'lion') {
        out.colors.hair = rnd() > 0.5 ? _lighten(out.colors.hair, 0.08) : _darken(out.colors.hair, 0.08);
    }
    _randomizeBelt(out, rnd);
    return out;
}

// ─── Natural-language notes parser & spec enrichment ──────────────────────

/** @type {Array<[RegExp, string]>} */
const _NOTE_BUILD_RULES = [
    [/\b(fat|heavy|rotund|obese|plump|portly|chubby)\b/, 'fat'],
    [/\b(stocky|bulky|stout|burly)\b/, 'stocky'],
    [/\b(muscular|buff|athletic|brawny|jacked)\b/, 'muscular'],
    [/\b(skinny|thin|slender|lanky|gaunt|wiry)\b/, 'skinny'],
    [/\b(slim|petite|lean)\b/, 'slim'],
];

/** @type {Array<[RegExp, number]>} */
const _NOTE_HEIGHT_RULES = [
    [/\b(giant|towering|very\s+tall)\b/, 1.16],
    [/\b(tall|lanky)\b/, 1.10],
    [/\b(tiny|mini|miniature)\b/, 0.84],
    [/\b(short|compact|dwarf)\b/, 0.88],
    [/\b(petite)\b/, 0.90],
    [/\b(average\s+height|normal\s+height)\b/, 1.0],
];

const _NOTE_HAIR_STYLES = [
    'bald', 'hooded', 'braids', 'ponytail', 'mohawk', 'spiky',
    'curly', 'wavy', 'flowing', 'messy', 'fade', 'bangs', 'bun', 'long', 'short',
];

/** @type {Array<[RegExp, string]>} */
const _NOTE_OUTFITS = [
    [/\b(open_jacket|open jacket|jacket)\b/, 'open_jacket'],
    [/\b(coat|trenchcoat|overcoat)\b/, 'coat'],
    [/\b(armor|armour|knight|plate)\b/, 'armor'],
    [/\b(hoodie)\b/, 'hoodie'],
    [/\b(tunic|robe)\b/, 'tunic'],
    [/\b(suspenders?)\b/, 'suspenders'],
];
/** @type {Array<[RegExp, string]>} */
const _NOTE_SHOES = [
    [/\b(hooves|hoof)\b/, 'hooves'],
    [/\b(paws|paw)\b/, 'paws'],
    [/\b(sneakers?)\b/, 'sneakers'],
    [/\b(boots?)\b/, 'boots'],
];
/** @type {Array<[RegExp, string]>} */
const _NOTE_BACKDROPS = [
    [/\b(forest|woods|meadow)\b/, 'forest'],
    [/\b(autumn|fall)\b/, 'autumn'],
    [/\b(castle|fortress|citadel)\b/, 'castle'],
    [/\b(dungeon|crypt)\b/, 'dungeon'],
    [/\b(lake|ocean|sea|beach|river)\b/, 'lake'],
    [/\b(cave|cavern)\b/, 'cave'],
    [/\b(clouds?|sky|heaven)\b/, 'clouds'],
    [/\b(city|urban|neon|downtown|street)\b/, 'city neon'],
    [/\b(ice|snow|frozen|winter|tundra|arctic)\b/, 'ice'],
    [/\b(fire|lava|volcano|inferno|hell)\b/, 'fire'],
    [/\b(magic|arcane|mystic)\b/, 'magic'],
    [/\b(gold|throne|palace|royal)\b/, 'gold'],
];

const _NOTE_COLORS = {
    red: '#c83434', crimson: '#b82234', scarlet: '#d82c24', ruby: '#a82038',
    maroon: '#6e1e26', burgundy: '#681c2c', coral: '#e46c5c', salmon: '#e67e6e',
    orange: '#e07428', amber: '#d89024', tangerine: '#e87c24', rust: '#a84420',
    terracotta: '#b85a3a', copper: '#b86834', ginger: '#c85828', auburn: '#8a3820',
    yellow: '#e6c838', gold: '#e0b038', golden: '#e0b038', blonde: '#e6c058',
    blond: '#e6c058', lemon: '#ead848', canary: '#edd438', mustard: '#c89a28',
    ochre: '#be8428', straw: '#d8be6a', cream: '#f0e6cc', ivory: '#f4eedc',
    green: '#388848', emerald: '#2ca05c', forest: '#2a6434', olive: '#6a7834',
    lime: '#6cc038', mint: '#66d098', sage: '#789872', moss: '#4a6838',
    jade: '#309872', teal: '#2a8a88', turquoise: '#30b4b0', cyan: '#30b8d8',
    aqua: '#44d0e0', blue: '#3a6ec8', azure: '#3488dc', cobalt: '#2c58b8',
    sapphire: '#284ca8', royal: '#3458b8', sky: '#68b0e8', navy: '#263e78',
    indigo: '#403488', cerulean: '#3680c0', ice: '#a4d8f0', steel: '#687c94',
    purple: '#7c48b8', violet: '#8c52cc', lavender: '#a884d8', lilac: '#bc96dc',
    plum: '#6c3468', magenta: '#c83c94', pink: '#e06894', rose: '#d4587c',
    fuchsia: '#d838a8', white: '#f2f0ea', snow: '#eef2f6', silver: '#a8b4c4',
    ash: '#989ca4', grey: '#7a828c', gray: '#7a828c', slate: '#545e6c',
    charcoal: '#343840', black: '#24242c', ebony: '#282220', obsidian: '#1e1c24',
    brown: '#6c4222', chestnut: '#783c1c', mahogany: '#602818', chocolate: '#54321c',
    cocoa: '#68442c', hazel: '#8c6238', umber: '#5c3c22', tan: '#c89868',
    beige: '#d8c09c', khaki: '#b4a270', sand: '#d6be88', taupe: '#8c7e70',
    bronze: '#9c6834', pale: '#f4d4ba', fair: '#f2c8a4', peach: '#f0b88c',
};

function _wingSlot(acc) {
    if (typeof acc !== 'object' || acc === null) return 'back';
    const st = String(acc.style ?? '').toLowerCase();
    return (st.includes('valkyrie') || acc.position === 'head_top') ? 'head_top' : 'back';
}

function _ensureAccessory(out, accObj, noteAdded) {
    const type = String(accObj.type || '').toLowerCase();
    const slot = type === 'wings' ? _wingSlot(accObj) : '';
    const hand = accObj.position === 'left_hand' || accObj.position === 'right_hand' ? accObj.position : '';

    out.accessories = out.accessories.filter(a => {
        const aType = _accType(a).toLowerCase();
        if (aType === type) {
            if (type !== 'wings') return false;
            return _wingSlot(a) !== slot;
        }
        const sameHandConflict = Boolean(hand) && typeof a === 'object' && a !== null && a.position === hand && !noteAdded?.has(a);
        return !sameHandConflict;
    });
    out.accessories.unshift(accObj);
    noteAdded?.add(accObj);
}

function _clearAnthroFromNonAnthro(out, text, noteAdded) {
    out.zones = {};
    if (!/\b(tail|paws?|hooves|hoof)\b/.test(text)) {
        out.accessories = out.accessories.filter(a => noteAdded?.has(a) || !['tail', 'antlers'].includes(_accType(a).toLowerCase()));
        if (out.colors.shoes_style === 'paws' || out.colors.shoes_style === 'hooves') {
            out.colors.shoes_style = 'boots';
        }
    }
}

function _applyOrcNotes(out, text, noteAdded) {
    out.template = 'monster';
    out.species = 'orc';
    if (/\b(red|crimson|scarlet|blood)\s+(?:\w+\s+)?orc\b/.test(text)) {
        out.colors.skin = '#c23e2c';
    } else if (/\b(green|emerald|olive)\s+(?:\w+\s+)?orc\b/.test(text) || !out.colors.skin) {
        out.colors.skin = '#52943a';
    } else if (out.colors.skin === '#eab580' || out.colors.skin === '#f0b984' || out.colors.skin === '#f5c69c') {
        out.colors.skin = '#52943a';
    }
    _clearAnthroFromNonAnthro(out, text, noteAdded);
    return true;
}

function _applyLionNotes(out, noteAdded) {
    out.template = 'anthro_biped';
    out.species = 'lion';
    out.colors.skin = '#df9b3c';
    out.colors.hair = '#6e2e10';
    out.colors.shoes_style = 'paws';
    out.zones = { belly: '#f4d28a', face_mask: '#ebb65e', ear_inner: '#f2b890' };
    _ensureAccessory(out, { type: 'tail', style: 'lion', color: '#df9b3c', size: 'large' }, noteAdded);
    return true;
}

function _applyRaccoonNotes(out, noteAdded) {
    out.template = 'anthro_biped';
    out.species = 'raccoon';
    out.colors.skin = '#747c88';
    out.colors.hair = '#3a3e48';
    out.colors.hair_style = 'bald';
    out.colors.shoes_style = 'paws';
    out.zones = { belly: '#d8dce2', face_mask: '#d8dce4', ear_inner: '#3a3e48' };
    _ensureAccessory(out, { type: 'tail', style: 'ringed', color: '#747c88', size: 'large' }, noteAdded);
    return true;
}

function _applyElfNotes(out, text, noteAdded) {
    out.template = 'humanoid';
    out.species = 'elf';
    if (/\b(drow|dark\s+elf)\b/.test(text)) {
        out.colors.skin = '#7b7290';
        out.colors.hair = '#eaeaf4';
    } else if (out.species !== 'elf' || ['#52943a', '#c23e2c', '#df9b3c', '#747c88'].includes(out.colors.skin)) {
        out.colors.skin = '#f5c69c';
    }
    _clearAnthroFromNonAnthro(out, text, noteAdded);
    return true;
}

function _applySpeciesNotes(out, text, noteAdded) {
    if (/\b(robot|android|cyborg|mech|automaton)\b/.test(text)) {
        out.template = 'robot';
        out.species = '';
        _clearAnthroFromNonAnthro(out, text, noteAdded);
        return true;
    }
    if (/\borcs?\b/.test(text)) return _applyOrcNotes(out, text, noteAdded);
    if (/\b(lion|leonin|lioness)\b/.test(text)) return _applyLionNotes(out, noteAdded);
    if (/\b(raccoon|tanuki)\b/.test(text)) return _applyRaccoonNotes(out, noteAdded);
    if (/\b(elf|elven|elvish|drow)\b/.test(text)) return _applyElfNotes(out, text, noteAdded);
    if (/\b(monster|goblin|troll|ogre)\b/.test(text)) {
        out.template = 'monster';
        out.species = '';
        _clearAnthroFromNonAnthro(out, text, noteAdded);
        return true;
    }
    if (/\b(anthro|furry|fox|wolf|beastkin|kemonomimi)\b/.test(text)) {
        out.template = 'anthro_biped';
        out.species = '';
        if (/\b(fox|wolf)\b/.test(text)) {
            _ensureAccessory(out, { type: 'tail', style: 'fluffy', color: out.colors.hair, size: 'large' }, noteAdded);
        }
        return true;
    }
    if (/\b(human|humanoid)\b/.test(text)) {
        out.template = 'humanoid';
        out.species = '';
        _clearAnthroFromNonAnthro(out, text, noteAdded);
        return true;
    }
    return false;
}

function _applyBuildAndTemplateNotes(out, text, noteAdded) {
    let swapped = false;
    for (const [rx, build] of _NOTE_BUILD_RULES) {
        if (rx.test(text)) { out.build = build; swapped = true; break; }
    }
    for (const [rx, hs] of _NOTE_HEIGHT_RULES) {
        if (rx.test(text)) { out.height_scale = hs; break; }
    }
    if (/\b(potbelly|pot[- ]?belly|round\s+belly|beer\s+belly|rotund)\b/.test(text)) out.belly = 0.22;
    else if (/\b(chubby\s+belly|soft\s+belly)\b/.test(text)) out.belly = 0.12;
    else if (/\b(flat\s+stomach|flat\s+belly)\b/.test(text)) out.belly = 0;

    if (/\b(heroic\s+shoulders?|ultra[- ]wide\s+shoulders?)\b/.test(text)) out.shoulder_width = 'heroic';
    else if (/\b(wide\s+shoulders?|broad[- ]shouldered|broad\s+shoulders?)\b/.test(text)) out.shoulder_width = 'wide';
    else if (/\b(narrow\s+shoulders?|slender\s+shoulders?|small\s+shoulders?)\b/.test(text)) out.shoulder_width = 'narrow';
    else if (/\b(normal\s+shoulders?|average\s+shoulders?)\b/.test(text)) out.shoulder_width = 'normal';

    if (/\b(chibi|miniature)\b/.test(text)) out.proportion = 'chibi';
    if (_applySpeciesNotes(out, text, noteAdded)) swapped = true;
    return swapped;
}

function _applyHairStyleNotes(out, text) {
    let changed = false;
    if (/\b(hood|hooded|cowl|cloaked)\b/.test(text)) {
        out.colors.hair_style = 'hooded';
        changed = true;
    } else {
        const hairMatch = _NOTE_HAIR_STYLES.find(s => new RegExp(`\\b${s}\\b`).test(text));
        if (hairMatch) { out.colors.hair_style = hairMatch; changed = true; }
        else if (/\b(buzzed|buzzcut|taper)\b/.test(text)) { out.colors.hair_style = 'fade'; changed = true; }
        else if (/\bfringe\b/.test(text)) { out.colors.hair_style = 'bangs'; changed = true; }
        else if (/\b(tousled|bedhead)\b/.test(text)) { out.colors.hair_style = 'messy'; changed = true; }
    }

    if (/\b(plaid|tartan|flannel)\b/.test(text)) out.colors.shirt_pattern = 'plaid';
    else if (/\b(stripes|striped)\b/.test(text)) out.colors.shirt_pattern = 'stripes';
    else if (/\b(checker|checkered)\b/.test(text)) out.colors.shirt_pattern = 'checker';
    return changed;
}

function _applyFacialHairNotes(out, text, silhouetteSwapped) {
    /** @type {Array<[RegExp, string]>} */
    const facialMap = [
        [/\b(full_beard|full beard|dwarf beard|long beard)\b/, 'full_beard'],
        [/\b(beard|bearded)\b/, 'beard'],
        [/\b(goatee)\b/, 'goatee'],
        [/\b(mustache|moustache)\b/, 'mustache'],
        [/\b(stubble)\b/, 'stubble'],
    ];
    const noBeard = /\b(no\s+beard|beard[- ]?free|clean[- ]?shaven|clean|shaved)\b/.test(text);
    const nonBeardRole = /\b(witch|elf|woman|girl|lady|female|princess|queen|sorceress|valkyrie)\b/.test(text);
    const anyRole = /\b(mage|wizard|rogue|knight|paladin|ranger|explorer|orc|lion|raccoon|ninja|assassin|archer|monk|pirate|scholar|berserker|warrior)\b/.test(text);

    if (!noBeard) {
        for (const [rx, kind] of facialMap) {
            if (rx.test(text)) { out.colors.facial_hair = kind; return; }
        }
    }
    if (noBeard || nonBeardRole || silhouetteSwapped || anyRole) {
        out.colors.facial_hair = '';
    }
}

function _resolveNoteColor(mod, word) {
    if (word.startsWith('#')) {
        const h = word.slice(1);
        if (h.length === 3) return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`;
        if (h.length === 6) return `#${h}`;
        return null;
    }
    const base = _NOTE_COLORS[word];
    if (!base) return null;
    if (mod === 'dark' || mod === 'deep') return _darken(base, 0.22);
    if (mod === 'light' || mod === 'bright' || mod === 'pale') return _lighten(base, 0.22);
    return base;
}

const _COLOR_SLOT_MAP = {
    skin: 'skin', fur: 'skin', scale: 'skin', scales: 'skin',
    hair: 'hair', mane: 'hair', beard: 'hair',
    eye: 'eye', eyes: 'eye',
    shirt: 'shirt', hoodie: 'shirt', tunic: 'shirt',
    jacket: 'jacket', coat: 'jacket',
    armor: 'armor', armour: 'armor',
    pants: 'pants', trousers: 'pants',
    shoes: 'shoes', shoe: 'shoes', boots: 'shoes', boot: 'shoes',
    sneakers: 'shoes', sneaker: 'shoes', hooves: 'shoes', hoof: 'shoes',
    paws: 'shoes', paw: 'shoes',
    hood: 'hood', cowl: 'hood',
    cape: 'accent', cloak: 'accent', scarf: 'accent',
};

const _ACC_COLOR_SLOT_MAP = {
    tail: 'tail',
    wing: 'wings', wings: 'wings',
    horn: 'horns', horns: 'horns',
};

const _COLOR_MODIFIERS = new Set(['dark', 'deep', 'light', 'bright', 'pale']);

function _applySlotColor(out, rawSlot, hex, noteAdded) {
    const accType = _ACC_COLOR_SLOT_MAP[rawSlot];
    if (accType) {
        const hit = out.accessories.find(a => _accType(a).toLowerCase() === accType);
        if (hit && typeof hit === 'object') hit.color = hex;
        else _ensureAccessory(out, { type: accType, color: hex, size: 'medium' }, noteAdded);
        return;
    }
    const key = _COLOR_SLOT_MAP[rawSlot];
    if (!key) return;
    if (key === 'hood') {
        out.colors.hood = hex;
        return;
    }
    out.colors[key] = hex;
    if (key === 'skin' && out.zones?.face_mask) {
        out.zones.face_mask = _mixColor(hex, '#ffffff', 0.16);
    }
}

function _extractColorMod(tokens, idx) {
    if (idx < 2) return '';
    return _COLOR_MODIFIERS.has(tokens[idx - 2]) ? tokens[idx - 2] : '';
}

function _applyTokenColorAt(out, tokens, i, noteAdded) {
    const tok = tokens[i];
    if (tok === 'hooded') {
        const hex = _resolveNoteColor(_extractColorMod(tokens, i), tokens[i - 1]);
        if (hex) out.colors.hood = hex;
        return;
    }
    if (!_COLOR_SLOT_MAP[tok] && !_ACC_COLOR_SLOT_MAP[tok]) return;
    const hex = _resolveNoteColor(_extractColorMod(tokens, i), tokens[i - 1]);
    if (hex) _applySlotColor(out, tok, hex, noteAdded);
}

function _applyColorWordNotes(out, text, noteAdded) {
    const tokens = text.match(/#[0-9a-f]{3,6}|[a-z0-9]+/g) ?? [];
    for (let i = 1; i < tokens.length; i++) {
        _applyTokenColorAt(out, tokens, i, noteAdded);
    }
}

function _applyOutfitNotes(out, text) {
    for (const [rx, style] of _NOTE_OUTFITS) {
        if (rx.test(text)) {
            out.colors.outfit_style = style;
            if (style === 'armor' && !out.colors.armor) out.colors.armor = '#8c96a4';
            return true;
        }
    }
    if (/\bcasual\b/.test(text)) {
        out.colors.outfit_style = /\b(t-?shirt|tee)\b/.test(text) ? '' : 'hoodie';
        if (!/\b(boots?|paws?|hooves)\b/.test(text)) out.colors.shoes_style = 'sneakers';
        out.accessories = out.accessories.filter(a => !['armor_chest', 'shoulder_pad', 'belt'].includes(_accType(a).toLowerCase()));
        return true;
    }
    return false;
}

function _applyStyleAndExprNotes(out, text, silhouetteSwapped, noteAdded) {
    const hairChanged = _applyHairStyleNotes(out, text);
    const outfitChanged = _applyOutfitNotes(out, text);

    for (const [rx, style] of _NOTE_SHOES) {
        if (rx.test(text)) { out.colors.shoes_style = style; break; }
    }

    _applyFacialHairNotes(out, text, silhouetteSwapped || hairChanged || outfitChanged);
    _applyColorWordNotes(out, text, noteAdded);

    for (const pose of _RAND_POSES) {
        if (new RegExp(`\\b${pose}\\b`).test(text)) { out.pose = pose; break; }
    }

    const exprTerms = [..._EXPRESSIONS, ...Object.keys(_EXPRESSION_ALIASES)];
    const exprHit = exprTerms.find(e => new RegExp(`\\b${e}\\b`).test(text));
    if (exprHit) {
        out.expression = _EXPRESSION_ALIASES[exprHit] ?? exprHit;
        return true;
    }
    return false;
}

function _applyTailStyleNotes(out, text, noteAdded) {
    /** @type {Array<[RegExp, string, string, string]>} */
    const tailRules = [
        [/\b(ringed|striped|raccoon)\s+tail\b/, 'ringed', out.colors.skin || '#747c88', 'large'],
        [/\b(lion|tufted)\s+tail\b/,            'lion',   out.colors.skin || '#df9b3c', 'large'],
        [/\b(demon|devil|spade|imp)\s+tail\b/,   'demon',  out.colors.accent || '#8a1c28', 'large'],
        [/\b(bob|short|deer|bunny)\s+tail\b/,    'bob',    out.colors.skin, 'small'],
        [/\b(fluffy|bushy|fox|wolf)\s+tail\b/,   'fluffy', out.colors.hair || out.colors.skin, 'large'],
    ];
    for (const [rx, style, color, size] of tailRules) {
        if (rx.test(text)) {
            _ensureAccessory(out, { type: 'tail', style, color, size }, noteAdded);
            return;
        }
    }
}

function _applyComposableAppendageNotes(out, text, noteAdded) {
    /** @type {Array<[RegExp, string]>} */
    const earMap = [
        [/\b(elf|elven)\s+ears?\b/, 'elf'],
        [/\borc\s+ears?\b/, 'orc'],
        [/\blion\s+ears?\b/, 'lion'],
        [/\braccoon\s+ears?\b/, 'raccoon'],
        [/\b(cat|feline|fox|wolf)\s+ears?\b/, 'cat'],
        [/\bhuman\s+ears?\b/, 'human'],
    ];
    for (const [rx, kind] of earMap) {
        if (rx.test(text)) { out.ears = kind; break; }
    }
    /** @type {Array<[string, RegExp, RegExp]>} */
    const flagRules = [
        ['tusks',       /\b(no\s+tusks?|without\s+tusks?)\b/, /\btusks?\b/],
        ['mane',        /\b(no\s+mane|without\s+mane)\b/,   /\bmane\b/],
        ['bandit_mask', /\b(no\s+mask|without\s+mask)\b/,   /\b(bandit\s+mask|eye\s+mask)\b/],
        ['muzzle',      /\b(no\s+muzzle|no\s+snout|human\s+face)\b/, /\b(muzzle|snout)\b/],
    ];
    for (const [prop, offRx, onRx] of flagRules) {
        if (offRx.test(text)) out[prop] = false;
        else if (onRx.test(text)) out[prop] = true;
    }
    _applyTailStyleNotes(out, text, noteAdded);
}

function _applyAccessoryNotes(out, text, noteAdded) {
    const noBelt = /\b(no\s+belt|without\s+(?:a\s+)?belt|beltless)\b/.test(text);
    if (noBelt) {
        out.accessories = out.accessories.filter(a => _accType(a).toLowerCase() !== 'belt');
    }

    /** @type {Array<{ rx: RegExp, item: Record<string, any> }>} */
    const simpleAcc = [
        { rx: /\b(glasses|spectacles)\b/, item: { type: 'glasses', color: '#24242c', size: 'medium' } },
        { rx: /\b(scarf)\b/, item: { type: 'scarf', color: out.colors.accent || '#c84028', size: 'medium' } },
        { rx: /\b(hat)\b/, item: { type: 'hat', color: out.colors.hair, size: 'medium' } },
        { rx: /\b(crown|tiara)\b/, item: { type: 'crown', color: '#f0c040', size: 'medium' } },
        { rx: /\b(halo)\b/, item: { type: 'halo', color: '#ffe470', size: 'medium' } },
        { rx: /\b(antlers?)\b/, item: { type: 'antlers', color: '#c8a66e', size: 'large' } },
        { rx: /\b(horns?)\b/, item: { type: 'horns', color: '#d8ccb8', size: 'medium' } },
        { rx: /\b(cape|cloak)\b/, item: { type: 'cape', color: out.colors.accent || '#b82838', size: 'medium' } },
        { rx: /\b(necklace|amulet|pendant)\b/, item: { type: 'necklace', color: out.colors.accent || '#f0c040', size: 'medium' } },
        { rx: /\b(gloves?|gauntlets?)\b/, item: { type: 'gloves', color: out.colors.shoes || '#3e2412', size: 'medium' } },
        { rx: /\b(shoulder_pad|pauldrons?)\b/, item: { type: 'shoulder_pad', color: out.colors.armor || out.colors.accent || '#7b8598', size: 'medium' } },
        { rx: /\b(sword|blade|katana|greatsword)\b/, item: { type: 'sword', color: out.colors.accent || '#5cc8ff', size: 'medium', position: 'right_hand' } },
        { rx: /\b(dagger|knife)\b/, item: { type: 'dagger', color: out.colors.accent || '#38d8c8', size: 'medium', position: 'right_hand' } },
        { rx: /\b(woodaxe|battleaxe|hatchet|axe)\b/, item: { type: 'battleaxe', color: out.colors.accent || '#d8a438', size: 'medium', position: 'right_hand' } },
        { rx: /\b(staff|wand|rod|scepter)\b/, item: { type: 'staff', color: out.colors.accent || '#5cc8ff', size: 'medium', position: 'right_hand' } },
        { rx: /\b(shield|buckler)\b/, item: { type: 'shield', color: out.colors.accent || '#3c68b8', size: 'medium', position: 'left_hand' } },
        { rx: /\b(book|tome|grimoire|codex)\b/, item: { type: 'book', color: out.colors.accent || '#8c3228', size: 'medium', position: 'left_hand' } },
        { rx: /\b(lantern|lamp)\b/, item: { type: 'lantern', color: '#e89828', size: 'medium', position: 'left_hand' } },
    ];
    for (const { rx, item } of simpleAcc) {
        if (rx.test(text)) _ensureAccessory(out, item, noteAdded);
    }
    if (!noBelt && /\bbelt\b/.test(text)) {
        _ensureAccessory(out, { type: 'belt', color: '#4a2a10', size: 'medium' }, noteAdded);
    }
    if (/\btail\b/.test(text) && !out.accessories.some(a => _accType(a).toLowerCase() === 'tail')) {
        _ensureAccessory(out, { type: 'tail', color: out.colors.hair, size: 'medium' }, noteAdded);
    }
    _applyComposableAppendageNotes(out, text, noteAdded);

    if (/\b(valkyrie)\b/.test(text)) {
        _ensureAccessory(out, { type: 'wings', style: 'valkyrie', color: '#f5d268', size: 'medium', position: 'head_top' }, noteAdded);
    }
    if (/\b(demon|bat)\b/.test(text) && /\bwings?\b/.test(text)) {
        _ensureAccessory(out, { type: 'wings', style: 'demon', color: '#7a1c30', size: 'large' }, noteAdded);
    } else if (/\b(fairy|fae|pixie)\b/.test(text)) {
        _ensureAccessory(out, { type: 'wings', style: 'fairy', color: '#7ce8ff', size: 'medium' }, noteAdded);
    } else if (/\b(angel|wings?)\b/.test(text)) {
        _ensureAccessory(out, { type: 'wings', style: 'angel', color: '#faf4e6', size: 'large' }, noteAdded);
    }
}

function _applyBackdropNotes(out, text) {
    const matched = [];
    for (const [rx, name] of _NOTE_BACKDROPS) {
        if (rx.test(text) && !matched.includes(name)) matched.push(name);
        if (matched.length >= 2) break;
    }
    if (matched.length > 0) out.backdrop = matched;

    if (/\b(dramatic|dark|noir)\b/.test(text)) out.lighting = 'dramatic';
    else if (/\b(eerie|spooky|haunted)\b/.test(text)) out.lighting = 'eerie';
    else if (/\b(warm|sunset|autumn)\b/.test(text)) out.lighting = 'warm';
    else if (/\b(cool|ice|winter|sky)\b/.test(text)) out.lighting = 'cool';
}

export function enrichSpecFromNotes(spec, notesText, variationSeed) {
    const out = _cloneSpec(spec);
    const text = String(notesText ?? '').toLowerCase();
    const noteAdded = new Set();
    let hasExplicitExpr = false;

    if (text.trim()) {
        const swapped = _applyBuildAndTemplateNotes(out, text, noteAdded);
        hasExplicitExpr = _applyStyleAndExprNotes(out, text, swapped, noteAdded);
        _applyAccessoryNotes(out, text, noteAdded);
        _applyBackdropNotes(out, text);
    }

    if (variationSeed !== undefined && variationSeed !== null && String(variationSeed) !== '') {
        const rnd = _seededRnd(`enrich|${variationSeed}`);
        out.seed = String(variationSeed);
        if (!hasExplicitExpr) {
            out.expression = _EXPRESSIONS[Math.floor(rnd() * _EXPRESSIONS.length)];
        }
        const swatch = _RAND_ACCENTS[Math.floor(rnd() * _RAND_ACCENTS.length)];
        out.colors.accent = _mixColor(out.colors.accent || swatch, swatch, 0.45);
        out.colors.shirt = rnd() > 0.5 ? _lighten(out.colors.shirt, 0.04) : _darken(out.colors.shirt, 0.04);
    }

    return out;
}

// Lighter belly fur strip overlaid on torso front — anthro all tiers
function _addBellyZone(g, c, bodyScale) {
    const bellyColor = c.zones?.belly;
    if (!bellyColor || bodyScale.bellyDepth >= 0.08) return;
    g.add(_box(bodyScale.bx * 0.65, 0.85, 0.06, bellyColor, 0, _Y.CHEST - 0.1, bodyScale.bz * 0.5 + 0.04));
}

// ─── Character builder ────────────────────────────────────────────────────

const _SIMPLE_ACCESSORIES = new Set([
    'hat', 'belt', 'cape', 'scarf', 'glasses', 'horns', 'antlers', 'tail', 'wings', 'necklace',
]);
const _HEAD_ACCESSORIES = new Set(['hat', 'crown', 'halo', 'glasses', 'horns', 'antlers']);
const _PROP_ACCESSORIES = new Set([
    'sword', 'blade', 'katana', 'greatsword', 'dagger', 'knife',
    'axe', 'woodaxe', 'hatchet', 'battleaxe',
    'staff', 'wand', 'scepter', 'rod', 'shield', 'buckler',
    'book', 'tome', 'grimoire', 'codex', 'lantern', 'lamp',
]);

function _addTierSleevesAndCollar(g, c, outfitStyle, bodyScale) {
    const style = (outfitStyle ?? '').toLowerCase();
    if (!style.includes('suspender')) return;
    const sleeveColor = _lighten(c.shirt, 0.04);
    const aw = (bodyScale?.armW ?? 0.50) + 0.045;
    if (_limbs.armL) _limbs.armL.add(_box(aw, 0.56, aw, sleeveColor, 0, -0.26, 0));
    if (_limbs.armR) _limbs.armR.add(_box(aw, 0.56, aw, sleeveColor, 0, -0.26, 0));
    const bx = bodyScale?.bx ?? 1;
    const bz = bodyScale?.bz ?? 0.62;
    g.add(_box(bx * 0.34, 0.12, bz + 0.01, _lighten(c.shirt, 0.2), 0, _Y.COLLAR, 0));
}

function _resolveFlag(primary, secondary, fallback) {
    if (primary !== undefined) return Boolean(primary);
    if (secondary !== undefined) return Boolean(secondary);
    return fallback;
}

function _resolveCharTraits(active, template) {
    const species  = String(active.species ?? active.colors?.species ?? '').toLowerCase().trim();
    const zones    = active.zones ?? active.colors?.zones ?? {};
    const cols     = active.colors ?? {};
    const hasMane  = _resolveFlag(active.mane, cols.mane, species === 'lion');
    const hasTusks = _resolveFlag(active.tusks, cols.tusks, species === 'orc');
    const hasBandit = _resolveFlag(active.bandit_mask, cols.bandit_mask, species === 'raccoon');
    const hasMuzzle = _resolveFlag(active.muzzle, cols.muzzle, template === 'anthro_biped');
    const earStyle = String(active.ears ?? cols.ears ?? _defaultEarStyle(species, template)).toLowerCase().trim();
    return {
        species, zones, hasMane, hasTusks, hasBandit, hasMuzzle, earStyle,
        c: {
            ..._defaultSpec().colors, ...cols, zones, species,
            mane: hasMane, tusks: hasTusks, bandit_mask: hasBandit, muzzle: hasMuzzle, ears: earStyle,
        },
    };
}

function _buildCharacter(spec) {
    const g          = new THREE.Group();
    const active     = spec ?? _defaultSpec();
    const tier       = active.tier ?? 'minimum';
    const template   = active.template ?? 'humanoid';
    const traits     = _resolveCharTraits(active, template);
    const { species, zones, hasMane, hasTusks, hasMuzzle, earStyle, c } = traits;
    const outfitSty  = (c.outfit_style ?? active.outfit_style ?? '').toLowerCase();
    const hasShell   = tier !== 'minimum' && /open_jacket|coat|jacket|armor|knight|hoodie|tunic/.test(outfitSty);
    const shoulderW  = active.shoulder_width ?? c.shoulder_width;
    const scaleOver  = { belly: active.belly ?? c.belly, height_scale: active.height_scale ?? c.height_scale, height: active.height ?? c.height };
    const bodyScale  = { ..._buildScale(active.build, shoulderW, scaleOver), hasShell };
    const charBaseY  = -0.90 + 0.60 * bodyScale.heightScale;
    const expression = _resolveExpression(active, c, template);
    const seedKey    = String(active.seed ?? active.name ?? `${c.skin}|${c.hair}|${c.shirt}|${bodyScale.buildKey}|${expression}`);

    _bodyScale = bodyScale;
    _currentHeightScale = bodyScale.heightScale;
    _charBaseY = charBaseY;
    const ctx  = _ctx();
    _limbs = { armL: null, armR: null, legL: null, legR: null, wingL: null, wingR: null, headGroup: null };
    _addBaseBody(g, c, bodyScale, { template, tier, expression, outfitSty });

    const headGroup = _limbs.headGroup;
    const hairWrap = new THREE.Group();
    if (bodyScale.headW !== 1 || bodyScale.headH !== 1) {
        hairWrap.scale.set(bodyScale.headW, bodyScale.headH, 1);
        hairWrap.position.y = _Y.HEAD * (1 - bodyScale.headH);
    }
    headGroup.add(hairWrap);

    const hairStyle = (c.hair_style ?? 'short').toLowerCase();
    if (!(hasMane && hairStyle !== 'hooded')) {
        addVoxelHair(hairWrap, c, ctx, tier, seedKey);
    }
    if (hasMuzzle || hasMane || ['lion', 'raccoon', 'cat', 'anthro'].includes(earStyle)) {
        _addAnthroFeatures(headGroup, c, { bodyGroup: g, bodyScale, tier, species, hasMuzzle, hasMane, earStyle });
    }
    if (template === 'anthro_biped' || c.zones?.belly) _addBellyZone(g, c, bodyScale);
    _addFace(headGroup, c, template, { tier, expression, bodyScale, species, earStyle, hasMuzzle, hasTusks });
    if ((c.facial_hair ?? '').toLowerCase() !== 'stubble') {
        addVoxelFacialHair(hairWrap, c, template, ctx, tier, seedKey);
    }

    if (tier !== 'minimum') _addTierSleevesAndCollar(g, c, outfitSty, bodyScale);
    addOutfitShells(g, _limbs, { ...active, colors: c, zones }, bodyScale, ctx);

    _applyTierAccessories(g, headGroup, active, c, tier);
    _applyTierTattoosAndCustom(g, active, bodyScale, tier);
    _applyHeadProportion(headGroup, active.proportion);

    g.scale.set(1, bodyScale.heightScale, 1);
    g.position.y = charBaseY;
    return g;
}

const _ACC_LIMITS = { minimum: 2, medium: 4, high: 6 };

function _applyTierAccessories(g, headGroup, active, c, tier) {
    const rawAccs = active.accessories ?? [];
    const list    = [...rawAccs];
    if (active.tail && !list.some(a => _accType(a).toLowerCase() === 'tail')) {
        const tObj = typeof active.tail === 'object' ? { type: 'tail', ...active.tail } : { type: 'tail', style: active.tail, color: c.hair, size: 'large' };
        list.push(tObj);
    }
    const limit    = _ACC_LIMITS[tier] ?? 2;
    const filtered = list.slice(0, limit).filter(a => tier !== 'minimum' || _SIMPLE_ACCESSORIES.has(_accType(a)));
    filtered.forEach(a => _renderAccessory(g, headGroup, a, c, tier));
}

function _applyTierTattoosAndCustom(g, active, bodyScale, tier) {
    if (tier === 'minimum') return;
    const medLocs = new Set(['chest', 'left_arm', 'right_arm', 'back']);
    const tattoos = tier === 'high'
        ? (active.tattoos ?? [])
        : (active.tattoos ?? []).filter(t => medLocs.has(t.location)).slice(0, 2);
    _addTattoos(g, tattoos, bodyScale.bx, bodyScale.bz);
    _renderCustomParts(g, active.custom_parts, tier === 'high' ? 24 : 12);
}

function _applyHeadProportion(headGroup, proportion) {
    if (proportion !== 'chibi' || !headGroup) return;
    const s = 1.24;
    headGroup.scale.setScalar(s);
    headGroup.position.y = _Y.COLLAR * (1 - s);
}

// ─── Clothing layer rule ──────────────────────────────────────────────────
// Every overlay must sit strictly OUTSIDE the surface it covers — never share
// a face plane (coplanar faces z-fight and shimmer). Layer offsets from the
// torso surface: hem +0.02 · pattern +0.035 · belt +0.06. Belt sizes off the
// live body scale so it clears every build.
let _bodyScale = { buildKey: 'medium', bx: 1, bz: 0.62, shoulderScale: 1, waistScale: 1, bellyDepth: 0, armW: 0.5, legW: 0.44, headW: 1, headH: 1, heightScale: 1, hasShell: false };

// Head — 1/5 hair band painted around all faces, hair-colour top face,
// painted pixel face on the front (+z). Voxel hair attaches onto this base.
function _addHead(g, c, template, bodyScale, expression) {
    const bald    = (c.hair_style ?? 'short') === 'bald' || Boolean(c.bandit_mask);
    const hairCol = _hairColor(c);
    const bands   = bald ? null : [{ from: 0, to: 0.2, color: hairCol }];
    const sideTex = _skinTexture(c.skin, bands, 'head');
    const topTex  = bald ? sideTex : _skinTexture(hairCol, null, 'headtop');
    const side    = () => _toonMat({ map: sideTex });
    const front   = _toonMat({ map: _faceTexture(c, template, expression) });
    // BoxGeometry material order: +x, -x, +y (top), -y, +z (front), -z
    const mesh = new THREE.Mesh(
        _smoothBevelBoxGeo(bodyScale.headW, bodyScale.headH, 1),
        [side(), side(), _toonMat({ map: topTex }), side(), front, side()],
    );
    mesh.castShadow    = true;
    mesh.receiveShadow = true;
    mesh.position.set(0, _Y.HEAD, 0);
    g.add(mesh);
}

function _addTorsoTaperSides(g, shirtBodyTex, bz, shoulderW, waistW) {
    const diff = (shoulderW - waistW) * 0.5;
    if (diff <= 0.01) return;
    // 3 overlapping side-lat steps (slightly recessed in Z to eliminate Z-fighting and horizontal chest seams)
    const steps = [
        { y: 1.75, h: 0.50, outW: shoulderW * 0.5,           d: bz * 0.96 },
        { y: 1.48, h: 0.48, outW: waistW * 0.5 + diff * 0.6, d: bz * 0.94 },
        { y: 1.22, h: 0.44, outW: waistW * 0.5 + diff * 0.25, d: bz * 0.92 },
    ];
    const innerAnchor = waistW * 0.28;
    for (const st of steps) {
        const spanW = Math.max(0.08, st.outW - innerAnchor);
        const cx = innerAnchor + spanW * 0.5;
        for (const side of [-1, 1]) {
            g.add(_texBox(spanW, st.h, st.d, shirtBodyTex, side * cx, st.y, 0));
        }
    }
}

function _addLowerHipFlare(g, shirtBodyTex, bz, shoulderW, waistW) {
    const diff = (waistW - shoulderW) * 0.5;
    if (diff <= 0.01) return;
    const steps = [
        { y: 1.04, h: 0.48, outW: waistW * 0.5,             d: bz * 0.96 },
        { y: 1.32, h: 0.44, outW: shoulderW * 0.5 + diff * 0.55, d: bz * 0.94 },
    ];
    const innerAnchor = shoulderW * 0.28;
    for (const st of steps) {
        const spanW = Math.max(0.08, st.outW - innerAnchor);
        const cx = innerAnchor + spanW * 0.5;
        for (const side of [-1, 1]) {
            g.add(_texBox(spanW, st.h, st.d, shirtBodyTex, side * cx, st.y, 0));
        }
    }
}

function _addShoulderCaps(g, c, bz, shoulderW) {
    const capCol = _lighten(c.shirt, 0.04);
    for (const side of [-1, 1]) {
        const cap = _noShadowBox(0.20, 0.22, bz * 0.86, capCol, side * (shoulderW * 0.5 - 0.07), 1.88, 0);
        g.add(_rotBox(cap, [0, 0, -side * 0.14]));
    }
}

function _bellyLayer(w, h, d, y, z, col, shirtBodyTex) {
    const m = col ? _noShadowBox(w, h, d, col, 0, y, z) : _texBox(w, h, d, shirtBodyTex, 0, y, z);
    m.castShadow = false;
    return m;
}

function _bellyTierColor(bellyHex, tone) {
    if (!bellyHex) return null;
    return tone > 0 ? _lighten(bellyHex, tone) : bellyHex;
}

function _addRotundBellyDome(g, bodyScale, bellyHex, shirtBodyTex, isJacket) {
    const { bx, bz, bellyDepth } = bodyScale;
    const frontBase = bz * 0.5;
    // Smooth 4-tier rotund tapered dome spanning y = 0.90..1.66 (no boxy ledges or shelf shadows)
    const tiers = [
        { wf: isJacket ? 0.56 : 0.94, h: 0.76, y: 1.28, df: 0.42, pad: 0.14, zOff: -0.05, tone: 0 },
        { wf: isJacket ? 0.50 : 0.82, h: 0.60, y: 1.24, df: 0.70, pad: 0.10, zOff: -0.03, tone: 0 },
        { wf: isJacket ? 0.42 : 0.66, h: 0.44, y: 1.22, df: 0.90, pad: 0.08, zOff: -0.02, tone: 0.02 },
        { wf: isJacket ? 0.32 : 0.48, h: 0.26, y: 1.21, df: 1.04, pad: 0.06, zOff: -0.01, tone: 0.04 },
    ];
    for (const t of tiers) {
        const col = _bellyTierColor(bellyHex, t.tone);
        const d = bellyDepth * t.df + t.pad;
        const z = frontBase + bellyDepth * (t.df * 0.5) + t.zOff;
        g.add(_bellyLayer(bx * t.wf, t.h, d, t.y, z, col, shirtBodyTex));
    }
}

function _addBellyDome(g, c, bodyScale, shirtBodyTex, outfitSty) {
    const { bx, bz, bellyDepth } = bodyScale;
    const isJacket = /open_jacket|coat|jacket/.test(outfitSty);
    const bellyHex = c.zones?.belly;
    if (bellyDepth >= 0.14) {
        _addRotundBellyDome(g, bodyScale, bellyHex, shirtBodyTex, isJacket);
        return;
    }

    const frontBase = bz * 0.5;
    const w1 = isJacket ? bx * 0.54 : bx * 0.86;
    const w2 = isJacket ? bx * 0.38 : bx * 0.62;
    g.add(_bellyLayer(w1, 0.64, bellyDepth * 0.75 + 0.08, 1.26, frontBase + bellyDepth * 0.32 - 0.02, bellyHex, shirtBodyTex));
    if (bellyDepth >= 0.07) {
        const outerCol = _bellyTierColor(bellyHex, 0.03);
        g.add(_bellyLayer(w2, 0.42, bellyDepth * 0.55 + 0.06, 1.24, frontBase + bellyDepth * 0.68 - 0.01, outerCol, shirtBodyTex));
    }
}

function _addTorso(g, c, bodyScale, opts) {
    const { tier, outfitSty } = opts;
    const { bx, bz, shoulderScale = 1, waistScale, bellyDepth, buildKey } = bodyScale;
    const shirtTex = _shirtTexture(c, tier, true);
    const shirtBodyTex = _shirtTexture(c, tier, false);
    const shoulderW = bx * shoulderScale;
    const waistW = bx * waistScale;

    // Single continuous main torso from y = 0.80..2.00 — ZERO horizontal chest seams or stripes
    if (shoulderW > waistW + 0.02) {
        g.add(_texBox(waistW, 1.20, bz, shirtTex, 0, _Y.CHEST, 0));
        _addTorsoTaperSides(g, shirtBodyTex, bz, shoulderW, waistW);
    } else if (waistW > shoulderW + 0.02) {
        g.add(_texBox(shoulderW, 1.20, bz, shirtTex, 0, _Y.CHEST, 0));
        _addLowerHipFlare(g, shirtBodyTex, bz, shoulderW, waistW);
    } else {
        g.add(_texBox(shoulderW, 1.20, bz, shirtTex, 0, _Y.CHEST, 0));
    }

    if ((buildKey === 'muscular' || shoulderScale >= 1.12) && !/armor|knight/.test(outfitSty)) {
        _addShoulderCaps(g, c, bz, shoulderW);
    }
    if (bellyDepth > 0 && !/armor|knight/.test(outfitSty)) {
        _addBellyDome(g, c, bodyScale, shirtBodyTex, outfitSty);
    }
}

// Shared base body — distinct anatomical proportions per build, limbs in pivot groups for idle animation.
function _addBaseBody(g, c, bodyScale, opts) {
    const { template, tier, expression, outfitSty } = opts;
    const { bx, bz, shoulderScale = 1, armW, legW, headW, buildKey } = bodyScale;
    _bodyScale = bodyScale;

    const headGroup = new THREE.Group();
    _addHead(headGroup, c, template, bodyScale, expression);
    if (buildKey === 'fat' || buildKey === 'stocky') {
        const jowlTex = _skinTexture(c.skin, null, 'jowl');
        headGroup.add(_texBox(headW + 0.10, 0.26, 0.68, jowlTex, 0, _Y.HEAD - 0.25, 0.04));
    }
    g.add(headGroup);
    _limbs.headGroup = headGroup;

    // 3D neck column bridging torso (y=2.00) to head (y=2.16) cleanly without chin stripe
    const neckTex = _skinTexture(_darken(c.skin, 0.04), null, 'neck');
    const neckMesh = _texBox(0.42 * headW, 0.22, 0.42, neckTex, 0, 2.09, 0);
    neckMesh.castShadow = false;
    g.add(neckMesh);

    _addTorso(g, c, bodyScale, { tier, outfitSty });

    // Arms positioned directly off actual shoulder width: (bx * shoulderScale) * 0.5 + armW * 0.5 + 0.02
    const armTex    = _skinTexture(c.skin, null, 'arm');
    const shoulderY = _Y.CHEST + 0.6;   // 2.0
    const armX      = (bx * shoulderScale) * 0.5 + armW * 0.5 + 0.02;
    const handTex   = _skinTexture(_lighten(c.skin, 0.08), null, 'hand');
    const handW     = armW * 0.92;

    const armL = new THREE.Group();
    armL.position.set(-armX, shoulderY, 0);
    armL.add(_texBox(armW, 0.92, armW, armTex, 0, -0.46, 0));
    const handL = _texBox(handW, 0.31, handW, handTex, -0.06, -1.05, 0.03);
    handL.rotation.set(0.05, 0.07, 0.05);
    armL.add(handL);
    g.add(armL);
    _limbs.armL = armL;

    const armR = new THREE.Group();
    armR.position.set(armX, shoulderY, 0);
    armR.add(_texBox(armW, 0.92, armW, armTex, 0, -0.46, 0));
    const handR = _texBox(handW, 0.31, handW, handTex, 0.06, -1.05, 0.03);
    handR.rotation.set(0.05, -0.07, -0.05);
    armR.add(handR);
    g.add(armR);
    _limbs.armR = armR;

    // Legs — soft cloth shading + painted cuff; flat shoes (widened legX clears heavy builds/sneakers)
    const legTex  = _skinTexture(c.pants, [{ from: 0.9, to: 1, color: _darken(c.pants, 0.1) }], 'leg', _CLOTH_NOISE);
    const shoeTex = _skinTexture(c.shoes, null, 'shoe');
    const hipTopY = _Y.HIP + 0.6;    // 0.8
    const legX    = Math.max(0.24, Math.max(legW * 0.5 + 0.05, 0.275 * bx));
    const shoeW   = Math.max(legW + 0.05, 0.48 * bx);

    const legL = new THREE.Group();
    legL.position.set(-legX, hipTopY, 0);
    legL.add(_texBox(legW, 1.2, 0.8 * bz, legTex,  0, -0.6,  0    ));
    legL.add(_texBox(shoeW, 0.28, 0.7,     shoeTex, 0, -1.26, 0.05 ));
    g.add(legL);
    _limbs.legL = legL;

    const legR = new THREE.Group();
    legR.position.set(legX, hipTopY, 0);
    legR.add(_texBox(legW, 1.2, 0.8 * bz, legTex,  0, -0.6,  0    ));
    legR.add(_texBox(shoeW, 0.28, 0.7,     shoeTex, 0, -1.26, 0.05 ));
    g.add(legR);
    _limbs.legR = legR;
}

// ─── Anthro & species features ────────────────────────────────────────────

function _defaultEarStyle(species, template) {
    if (species === 'orc') return 'orc';
    if (species === 'elf') return 'elf';
    if (species === 'lion') return 'lion';
    if (species === 'raccoon') return 'raccoon';
    if (template === 'anthro_biped') return 'anthro';
    return 'human';
}

function _addLionMane(headGroup, bodyGroup, c, bodyScale) {
    const hairStyle = (c.hair_style ?? '').toLowerCase();
    const maneCol = c.hair && c.hair !== '#6b4423' ? c.hair : '#6e2e10';
    const maneDark = _darken(maneCol, 0.14);
    const maneLight = _lighten(maneCol, 0.10);
    const headW = bodyScale?.headW ?? 1;
    const bx = bodyScale?.bx ?? 1;
    const bz = bodyScale?.bz ?? 0.62;

    if (hairStyle !== 'hooded') {
        // Crown & forehead crest
        headGroup.add(_box(1.26 * headW, 0.28, 1.02, maneCol, 0, 3.24, -0.08));
        headGroup.add(_box(1.06 * headW, 0.20, 0.88, maneLight, 0, 3.39, -0.10));
        for (const tx of [-0.28, 0, 0.28]) {
            headGroup.add(_rotBox(_box(0.24, 0.16, 0.20, maneLight, tx * headW, 3.14, 0.42), [0.18, 0, -tx * 0.2]));
        }
        // Thick left & right side ruff + flared tufts
        for (const side of [-1, 1]) {
            headGroup.add(_box(0.28, 1.06, 0.94, maneCol, side * (0.50 * headW + 0.12), 2.68, -0.06));
            headGroup.add(_rotBox(_box(0.18, 0.42, 0.48, maneLight, side * (0.50 * headW + 0.22), 2.94, -0.04), [0, 0, -side * 0.16]));
            headGroup.add(_rotBox(_box(0.18, 0.44, 0.48, maneDark,  side * (0.50 * headW + 0.22), 2.48, -0.08), [0, 0, -side * 0.18]));
        }
        // Back mane cascade
        headGroup.add(_box(1.28 * headW, 1.18, 0.26, maneDark, 0, 2.64, -0.56));
        headGroup.add(_box(1.06 * headW, 0.94, 0.22, maneCol,  0, 2.52, -0.68));
    }

    // Chin ruff & upper chest mane collar (clears 3D snout)
    headGroup.add(_box(0.86 * headW, 0.24, 0.44, maneCol,   0, 2.14, 0.24));
    headGroup.add(_box(0.58 * headW, 0.22, 0.26, maneLight, 0, 2.02, 0.36));
    if (bodyGroup) {
        const zChest = bz * 0.5 + (bodyScale?.hasShell ? 0.13 : 0.08);
        bodyGroup.add(_box(Math.min(1.18, bx * 0.92), 0.34, 0.24, maneDark, 0, 1.92, zChest));
        bodyGroup.add(_box(0.54, 0.26, 0.18, maneCol, 0, 1.74, zChest + 0.04));
    }
}

function _addTopAnthroEars(g, c, earStyle) {
    if ((c.hair_style ?? '').toLowerCase() === 'hooded') return;
    const zones = c.zones ?? {};
    if (earStyle === 'lion') {
        const earInner = zones.ear_inner ?? _lighten(c.skin, 0.22);
        for (const side of [-1, 1]) {
            g.add(_rotBox(_box(0.24, 0.22, 0.15, c.skin, side * 0.44, 3.36, 0.12), [0, 0, -side * 0.22]));
            g.add(_rotBox(_box(0.14, 0.13, 0.06, earInner, side * 0.44, 3.36, 0.175), [0, 0, -side * 0.22]));
        }
        return;
    }
    if (earStyle === 'raccoon') {
        const earInner = zones.ear_inner ?? '#3a3e48';
        for (const side of [-1, 1]) {
            g.add(_rotBox(_box(0.24, 0.24, 0.14, c.skin, side * 0.34, 3.24, -0.02), [0, 0, -side * 0.18]));
            g.add(_rotBox(_box(0.15, 0.16, 0.12, '#22242c', side * 0.38, 3.41, -0.02), [0, 0, -side * 0.18]));
            g.add(_rotBox(_box(0.10, 0.20, 0.10, '#eef2f6', side * 0.25, 3.28, 0.01), [0, 0, -side * 0.12]));
            g.add(_rotBox(_box(0.12, 0.16, 0.05, earInner, side * 0.34, 3.24, 0.04), [0, 0, -side * 0.18]));
        }
        return;
    }
    const earBase = c.hair || c.skin;
    const earInner = zones.ear_inner ?? _lighten(earBase, 0.22);
    const cuffCol  = _lighten(earBase, 0.10);
    for (const side of [-1, 1]) {
        g.add(_rotBox(_box(0.24, 0.36, 0.14, earBase, side * 0.32, 3.28, -0.05), [0, 0, -side * 0.14]));
        g.add(_rotBox(_box(0.14, 0.22, 0.12, earBase, side * 0.37, 3.55, -0.05), [0, 0, -side * 0.16]));
        g.add(_rotBox(_box(0.10, 0.18, 0.16, cuffCol, side * 0.43, 3.24, -0.03), [0, 0, -side * 0.26]));
        g.add(_rotBox(_box(0.12, 0.24, 0.055, earInner, side * 0.32, 3.27, 0.025), [0, 0, -side * 0.14]));
    }
}

function _addSpeciesMuzzle(g, c, tier, species) {
    const zones = c.zones ?? {};
    const muzzleColor = zones.face_mask ?? _darken(c.skin, 0.07);
    const bridgeColor = _mixColor(muzzleColor, c.skin, 0.35);

    if (species === 'lion') {
        // Broad feline snout + dark inverted triangle nose
        g.add(_box(0.54, 0.24, 0.26, muzzleColor, 0, 2.38, 0.55));
        g.add(_box(0.28, 0.14, 0.20, bridgeColor, 0, 2.52, 0.54));
        g.add(_noShadowBox(0.22, 0.07, 0.09, '#1a1210', 0, 2.49, 0.70));
        g.add(_noShadowBox(0.12, 0.07, 0.09, '#1a1210', 0, 2.43, 0.705));
        g.add(_noShadowBox(0.035, 0.08, 0.04, '#2b1c17', 0, 2.36, 0.69));
        return;
    }
    if (species === 'raccoon') {
        // Compact pale muzzle + pointed dark nose tip
        const racMuzzle = zones.face_mask ?? '#dfe3ea';
        g.add(_box(0.38, 0.20, 0.24, racMuzzle, 0, 2.38, 0.54));
        g.add(_box(0.22, 0.11, 0.22, '#eef2f6', 0, 2.49, 0.56));
        g.add(_noShadowBox(0.13, 0.09, 0.10, '#1a1a22', 0, 2.47, 0.69));
        return;
    }

    // Standard 2-tier 3D muzzle (main snout + upper nose bridge + nose pad + flared nostrils)
    g.add(_box(0.48, 0.26, 0.30, muzzleColor, 0, 2.38, 0.56));
    g.add(_box(0.30, 0.13, 0.22, bridgeColor, 0, 2.52, 0.56));
    g.add(_noShadowBox(0.18, 0.11, 0.10, '#1a1210', 0, 2.47, 0.72));
    g.add(_noShadowBox(0.07, 0.07, 0.06, '#2b1c17', -0.095, 2.45, 0.71));
    g.add(_noShadowBox(0.07, 0.07, 0.06, '#2b1c17',  0.095, 2.45, 0.71));
    if (tier !== 'minimum') {
        g.add(_noShadowBox(0.06, 0.03, 0.02, '#4a3c38', -0.03, 2.50, 0.765));
    }
}

function _addAnthroFeatures(g, c, opts = {}) {
    const { bodyGroup = null, bodyScale = null, tier = 'high', species = '', hasMuzzle = true, hasMane = false, earStyle = 'anthro' } = opts;
    if (hasMuzzle) {
        _addSpeciesMuzzle(g, c, tier, species);
    }
    if (hasMane) {
        _addLionMane(g, bodyGroup, c, bodyScale);
    }
    if (['lion', 'raccoon', 'cat', 'anthro'].includes(earStyle)) {
        _addTopAnthroEars(g, c, earStyle);
    }
}

// ─── Face features — 3D sculpted nose, eyebrows, mouth relief & layered ears

const _BROW_ANGLES = {
    fierce:     { ly: -0.035, ry: -0.035, lrz: -0.30, rrz:  0.30 },
    determined: { ly: -0.01,  ry: -0.01,  lrz: -0.12, rrz:  0.12 },
    curious:    { ly:  0.05,  ry: -0.01,  lrz:  0.14, rrz: -0.05 },
    smirk:      { ly: -0.01,  ry:  0.04,  lrz: -0.06, rrz: -0.14 },
    cheerful:   { ly:  0.02,  ry:  0.02,  lrz:  0.08, rrz: -0.08 },
    grin:       { ly:  0.035, ry:  0.035, lrz:  0.12, rrz: -0.12 },
    wink:       { ly:  0.04,  ry: -0.025, lrz:  0.15, rrz: -0.14 },
    stoic:      { ly:  0,     ry:  0,     lrz:  0,    rrz:  0    },
};

function _addBrows3D(g, c, expression, headW, headH) {
    const cfg = _BROW_ANGLES[expression] ?? _BROW_ANGLES.stoic;
    let browCol = _darken(_hairColor(c), 0.04);
    let bw = 0.22;
    let bh = 0.055;
    let bd = 0.05;
    if (c.bandit_mask) {
        browCol = '#eef2f6';
    } else if (c.species === 'orc') {
        browCol = _darken(c.skin, 0.24);
        bw = 0.25; bh = 0.072; bd = 0.068;
    }
    const by = _Y.HEAD + 0.25 * headH;
    const bx = 0.21 * headW;
    g.add(_rotBox(_noShadowBox(bw, bh, bd, browCol, -bx, by + cfg.ly, 0.522), [0, 0, cfg.lrz]));
    g.add(_rotBox(_noShadowBox(bw, bh, bd, browCol,  bx, by + cfg.ry, 0.522), [0, 0, cfg.rrz]));
}

function _addMouthRelief3D(g, c, expression, headW, headH) {
    const facial = (c.facial_hair ?? '').toLowerCase();
    if (facial && facial !== 'none' && facial !== 'stubble') return;
    const yMouth = _Y.HEAD - 0.275 * headH;
    const lipShade = _darken(c.skin, 0.12);

    if (expression === 'grin') {
        // Full-width 3D upper teeth matching the painted laugh width (zero dark [ ] brackets)
        g.add(_noShadowBox(0.33 * headW, 0.050, 0.032, '#fcf8f0', 0, yMouth + 0.025, 0.514));
        g.add(_noShadowBox(0.25 * headW, 0.024, 0.026, lipShade,  0, yMouth - 0.048, 0.514));
        return;
    }
    if (expression === 'cheerful') {
        // Sweet warm crescent smile — no giant tooth block
        g.add(_noShadowBox(0.20 * headW, 0.024, 0.024, lipShade, 0, yMouth - 0.01, 0.514));
        return;
    }
    if (expression === 'wink') {
        const teeth = _noShadowBox(0.27 * headW, 0.042, 0.030, '#fcf8f0', 0, yMouth + 0.02, 0.514);
        g.add(_rotBox(teeth, [0, 0, -0.05]));
        g.add(_noShadowBox(0.20 * headW, 0.022, 0.024, lipShade, 0, yMouth - 0.035, 0.514));
        return;
    }
    if (expression === 'fierce') {
        g.add(_noShadowBox(0.33 * headW, 0.034, 0.032, '#f5efe4', 0, yMouth + 0.03, 0.514));
        g.add(_noShadowBox(0.27 * headW, 0.026, 0.028, '#eae3d6', 0, yMouth - 0.03, 0.514));
        for (const side of [-1, 1]) {
            g.add(_noShadowBox(0.042 * headW, 0.052, 0.036, '#fffbf2', side * 0.115 * headW, yMouth + 0.005, 0.520));
        }
        return;
    }
    g.add(_noShadowBox(0.14 * headW, 0.028, 0.024, lipShade, 0, yMouth - 0.01, 0.514));
}

function _addOrcTusks(g, headW, hasMuzzle) {
    const zPos = hasMuzzle ? 0.69 : 0.54;
    for (const side of [-1, 1]) {
        const tx = side * 0.16 * headW;
        g.add(_rotBox(_noShadowBox(0.065, 0.16, 0.065, '#f4ecd6', tx, 2.28, zPos), [0.18, 0, -side * 0.10]));
        g.add(_rotBox(_noShadowBox(0.045, 0.08, 0.045, '#fffaf0', tx - side * 0.01, 2.37, zPos + 0.02), [0.16, 0, -side * 0.12]));
    }
}

function _addSideEars(g, c, earStyle, headW, headH, tier) {
    const earCol = _darken(_mixColor(c.skin, '#e09090', earStyle === 'orc' ? 0.12 : 0.3), 0.06);
    const innerCol = _darken(earCol, 0.12);
    const earY = _Y.HEAD - 0.03 * headH;

    if (earStyle === 'elf') {
        const ex = headW * 0.5 + 0.055;
        for (const side of [-1, 1]) {
            g.add(_rotBox(_box(0.16, 0.18, 0.12, earCol, side * ex, earY + 0.02, 0), [0, 0, side * 0.25]));
            g.add(_rotBox(_box(0.14, 0.08, 0.08, earCol, side * (ex + 0.075), earY + 0.06, -0.01), [0, 0, side * 0.25]));
            if (tier !== 'minimum') {
                g.add(_rotBox(_box(0.08, 0.10, 0.05, innerCol, side * (ex + 0.005), earY + 0.02, 0.035), [0, 0, side * 0.25]));
            }
        }
        return;
    }

    if (earStyle === 'orc') {
        const ex = headW * 0.5 + 0.05;
        for (const side of [-1, 1]) {
            g.add(_rotBox(_box(0.14, 0.18, 0.15, earCol, side * ex, earY + 0.01, 0), [0, 0, -side * 0.42]));
            g.add(_rotBox(_box(0.13, 0.09, 0.11, earCol, side * (ex + 0.09), earY + 0.07, -0.01), [0, 0, -side * 0.58]));
            if (tier !== 'minimum') {
                g.add(_rotBox(_box(0.06, 0.11, 0.07, innerCol, side * (ex + 0.01), earY + 0.01, 0.02), [0, 0, -side * 0.42]));
            }
        }
        return;
    }

    if (earStyle !== 'human') return;
    const earX = headW * 0.5 + 0.03;
    _boxes(g, earCol, [
        [0.08, 0.22, 0.20, -earX, earY, 0],
        [0.08, 0.22, 0.20,  earX, earY, 0],
    ]);
    if (tier !== 'minimum') {
        const cupX = headW * 0.5 + 0.056;
        _boxes(g, innerCol, [
            [0.045, 0.13, 0.11, -cupX, earY, 0.015],
            [0.045, 0.13, 0.11,  cupX, earY, 0.015],
        ]);
    }
}

function _addFace(g, c, template, opts = {}) {
    const {
        tier = 'high',
        expression = 'smirk',
        bodyScale = { headW: 1, headH: 1 },
        species = '',
        earStyle = 'human',
        hasMuzzle = false,
        hasTusks = false,
    } = opts;
    const headW = bodyScale?.headW ?? 1;
    const headH = bodyScale?.headH ?? 1;

    _addBrows3D(g, c, expression, headW, headH);

    if (hasMuzzle) {
        const muzzleCol = c.zones?.face_mask ?? _darken(c.skin, 0.07);
        const mouthZ = species === 'raccoon' ? 0.675 : 0.715;
        g.add(_box(0.34, 0.08, 0.22, _darken(muzzleCol, 0.08), 0, 2.23, 0.54));
        g.add(_noShadowBox(0.22, 0.036, 0.032, _darken(c.skin, 0.32), 0, 2.275, mouthZ));
        if (expression === 'grin' || expression === 'cheerful' || expression === 'fierce') {
            g.add(_noShadowBox(0.045, 0.042, 0.03, '#f8f4ea', -0.08, 2.265, mouthZ + 0.003));
            g.add(_noShadowBox(0.045, 0.042, 0.03, '#f8f4ea',  0.08, 2.265, mouthZ + 0.003));
        }
        if (hasTusks) _addOrcTusks(g, headW, true);
        _addSideEars(g, c, earStyle, headW, headH, tier);
        return;
    }

    // Protruding 3D voxel nose (non-shadow-casting to avoid mustache/lip stripes)
    const noseCol = _mixColor(_darken(c.skin, 0.05), '#e08878', species === 'orc' ? 0.05 : 0.14);
    const noseW = species === 'orc' ? 0.16 : 0.13;
    g.add(_noShadowBox(noseW, 0.15, 0.08, noseCol, 0, _Y.HEAD - 0.08 * headH, 0.525));

    if (tier !== 'minimum') {
        _addMouthRelief3D(g, c, expression, headW, headH);
    }
    if (hasTusks) _addOrcTusks(g, headW, false);
    _addSideEars(g, c, earStyle, headW, headH, tier);
}

function _renderCustomParts(g, parts = [], limit = 24) {
    const rad = deg => (Number(deg) || 0) * Math.PI / 180;
    parts.slice(0, limit).forEach(p => {
        const rot = (p.rx || p.ry || p.rz) ? [rad(p.rx), rad(p.ry), rad(p.rz)] : undefined;
        g.add(_rotBox(_box(p.w, p.h, p.d, p.color, p.x, p.y, p.z), rot));
    });
}

// ─── Accessory dispatcher ─────────────────────────────────────────────────

function _hairColor(c) { return _darken(c.hair || '#6b4423', 0.04); }

function _renderWingsAccessory(g, headGroup, acc, c, tier) {
    const pos   = typeof acc === 'object' && acc !== null ? (acc.position ?? '') : '';
    const style = typeof acc === 'object' && acc !== null ? (acc.style ?? '').toLowerCase() : '';
    const host  = (style.includes('valkyrie') || pos === 'head_top') ? headGroup : g;
    const wp    = addVoxelWings(host, acc, c, tier, _ctx());
    if (wp) {
        _limbs.wingL = wp.wingL;
        _limbs.wingR = wp.wingR;
    }
}

function _renderAccessory(g, headGroup, acc, c, tier) {
    const type   = _accType(acc).toLowerCase();
    const color  = _accColor(acc, c.accent);
    const sc     = _accScale(acc);
    const pos    = typeof acc === 'string' ? '' : (acc.position ?? '');
    const style  = typeof acc === 'string' ? '' : (acc.style ?? '');
    const target = _HEAD_ACCESSORIES.has(type) ? headGroup : g;

    if (type === 'wings') { _renderWingsAccessory(g, headGroup, acc, c, tier); return; }
    if (type === 'belt')  { addBeltWithBuckle(g, color, _bodyScale, _ctx()); return; }
    if (_PROP_ACCESSORIES.has(type)) {
        if (tier !== 'minimum') addVoxelProp(_limbs, acc, c, _ctx());
        return;
    }

    _renderStandardAccessory(target, { type, color, sc, pos, style, c, tier });
}

function _renderStandardAccessory(target, opt) {
    const { type, color, sc, pos, style, c, tier } = opt;
    switch (type) {
        case 'hat':          _addHat(target, c, sc);                                     break;
        case 'crown':        _addCrown(target, color, sc);                               break;
        case 'halo':         _addHalo(target, color, sc);                                break;
        case 'glasses':      _addGlasses(target, color);                                 break;
        case 'scarf':        _addScarf(target, color, sc);                               break;
        case 'cape':         _addCape(target, color, sc);                                break;
        case 'horns':        _addHorns(target, color, sc);                               break;
        case 'antlers':      _addAntlers(target, color, sc);                             break;
        case 'necklace':     _addNecklace(target, color);                                break;
        case 'tail':         _addTail(target, color || c.hair, sc, style, c.species);    break;
        case 'shoulder_pad': _addShoulderPad(color, sc, pos);                            break;
        case 'armor_chest':  if (tier !== 'minimum' && !_bodyScale.hasShell) _addArmorChest(target, color, sc); break;
        case 'gloves':       if (tier === 'medium')  _addGloves(color, pos);             break;
    }
}

// ─── Accessories ──────────────────────────────────────────────────────────

function _addGlasses(group, color) {
    const hw = _bodyScale.headW ?? 1;
    const gx = 0.21 * hw;
    _boxes(group, color, [
        [0.28, 0.18, 0.06, -gx, 2.72, 0.51],
        [0.28, 0.18, 0.06,  gx, 2.72, 0.51],
        [0.14 * hw, 0.05, 0.05, 0, 2.72, 0.51],
    ]);
}

function _addHat(group, c, sc) {
    const hw = _bodyScale.headW ?? 1;
    const hy = _Y.HEAD + 0.71 * (_bodyScale.headH ?? 1);
    _boxes(group, c.hair, [
        [1.14 * sc * hw, 0.14,      1.14 * sc, 0, hy,        0],
        [0.86 * sc * hw, 0.52 * sc, 0.86 * sc, 0, hy + 0.29, 0],
    ]);
}

function _addCrown(group, color, sc) {
    const hw = _bodyScale.headW ?? 1;
    const cy = _Y.HEAD + 0.71 * (_bodyScale.headH ?? 1);
    _boxes(group, color, [
        [0.98 * sc * hw, 0.12,      0.98 * sc,  0,         cy,        0],
        [0.14,           0.28 * sc, 0.14,      -0.32 * hw, cy + 0.14, 0],
        [0.14,           0.36 * sc, 0.14,       0,         cy + 0.18, 0],
        [0.14,           0.28 * sc, 0.14,       0.32 * hw, cy + 0.14, 0],
    ]);
}

function _addHalo(group, color, sc) {
    const r = 0.54 * sc;
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        group.add(_glowBox(0.18, 0.08, 0.18, color, Math.sin(a) * r, 3.70, Math.cos(a) * r, { intensity: 1.3 }));
    }
}

function _addScarf(group, color, sc) {
    const dark = _darken(color, 0.08);
    const fz   = _bodyScale.bz * 0.5 + 0.06;
    _boxes(group, color, [
        [0.88, 0.26 * sc, 0.32,  0,    2.12,  0.24, [0.05,  0.1,  0.04]],
        [0.88, 0.28 * sc, 0.3,   0,    2.15, -0.24, [-0.04, -0.08, 0  ]],
        [0.3,  0.26 * sc, 0.6,  -0.38, 2.12,  0,    [0,     0.09, 0.05]],
        [0.3,  0.24 * sc, 0.6,   0.38, 2.14,  0,    [0,    -0.07, -0.04]],
    ]);
    _boxes(group, color, [
        [0.27, 0.44 * sc, 0.14, -0.13, 1.76, fz,        [0.07, 0, 0.13]],
        [0.23, 0.32 * sc, 0.12, -0.15, 1.16, fz + 0.05, [0.05, 0, 0.16]],
    ]);
    _boxes(group, dark, [
        [0.25, 0.4 * sc, 0.13, -0.2, 1.45, fz + 0.03, [0.09, 0, -0.11]],
    ]);
}

function _addCape(group, color, sc) {
    group.add(_box(0.95 * sc, 1.35 * sc, 0.1, color, 0, 1.3, -(_bodyScale.bz * 0.5 + 0.1)));
}

function _addHorns(group, color, sc) {
    _boxes(group, color, [
        [0.18, 0.55 * sc, 0.18, -0.28, 3.45, 0],
        [0.18, 0.55 * sc, 0.18,  0.28, 3.45, 0],
    ]);
}

function _addAntlers(group, color, sc = 1) {
    const col = color || '#7a5018';
    const dark = _darken(col, 0.15);
    _boxes(group, col, [
        [0.15*sc, 0.5*sc,  0.12*sc, -0.3,       3.28, 0.05],
        [0.13*sc, 0.38*sc, 0.1*sc,  -0.48*sc,   3.68, 0.04],
        [0.72*sc, 0.16*sc, 0.1*sc,  -0.82*sc,   3.92, 0.04],
        [0.12*sc, 0.3*sc,  0.08*sc, -0.5*sc,    4,    0.04],
        [0.12*sc, 0.38*sc, 0.08*sc, -0.74*sc,   4,    0.04],
        [0.12*sc, 0.42*sc, 0.08*sc, -0.98*sc,   4,    0.04],
        [0.1*sc,  0.26*sc, 0.08*sc, -1.16*sc,   3.95, 0.04],
        [0.1*sc,  0.22*sc, 0.08*sc, -0.32*sc,   3.72, 0.05],
    ]);
    _boxes(group, dark, [
        [0.15*sc, 0.5*sc,  0.12*sc,  0.3,       3.28, 0.05],
        [0.13*sc, 0.38*sc, 0.1*sc,   0.48*sc,   3.68, 0.04],
        [0.72*sc, 0.16*sc, 0.1*sc,   0.82*sc,   3.92, 0.04],
        [0.12*sc, 0.3*sc,  0.08*sc,  0.5*sc,    4,    0.04],
        [0.12*sc, 0.38*sc, 0.08*sc,  0.74*sc,   4,    0.04],
        [0.12*sc, 0.42*sc, 0.08*sc,  0.98*sc,   4,    0.04],
        [0.1*sc,  0.26*sc, 0.08*sc,  1.16*sc,   3.95, 0.04],
        [0.1*sc,  0.22*sc, 0.08*sc,  0.32*sc,   3.72, 0.05],
    ]);
}

function _addNecklace(group, color) {
    const fz = _bodyScale.bz * 0.5 + 0.05;
    group.add(_box(0.72, 0.04, 0.04, _lighten(color, 0.15), 0, 2,    fz));
    group.add(_box(0.14, 0.14, 0.06, color,                 0, 1.87, fz));
}

function _addTail(group, color, sc = 1, style = '', species = '') {
    const st = String(style || '').toLowerCase();
    const sp = String(species || '').toLowerCase();
    const base = color || '#747c88';
    const light = _lighten(base, 0.28);

    if (sp === 'raccoon' || st === 'ringed') {
        // 5-ringed striped raccoon tail curving backward
        const dark = '#22242c';
        const band = _lighten(base, 0.14);
        const segs = [
            [0.24, 0.22, 0.24, 0, 0.74, -0.54, band, [0.35, 0, 0]],
            [0.26, 0.22, 0.26, 0, 0.58, -0.70, dark, [0.55, 0, 0]],
            [0.27, 0.22, 0.27, 0, 0.42, -0.88, band, [0.75, 0, 0]],
            [0.25, 0.22, 0.25, 0, 0.32, -1.07, dark, [0.95, 0, 0]],
            [0.20, 0.22, 0.20, 0, 0.27, -1.25, band, [1.10, 0, 0]],
            [0.16, 0.16, 0.18, 0, 0.24, -1.40, dark, [1.15, 0, 0]],
        ];
        segs.forEach(([w, h, d, x, y, z, col, rot]) => group.add(_rotBox(_box(w, h, d, col, x, y, z), rot)));
        return;
    }

    if (sp === 'lion' || st === 'lion' || st === 'tufted') {
        const tuftCol = sp === 'lion' ? '#6e2e10' : _darken(base, 0.35);
        group.add(_rotBox(_box(0.11, 0.44, 0.11, base, 0, 0.66, -0.52), [0.42, 0, 0]));
        group.add(_rotBox(_box(0.10, 0.42, 0.10, base, 0, 0.34, -0.72), [0.78, 0, 0]));
        group.add(_rotBox(_box(0.22, 0.24, 0.22, tuftCol, 0, 0.14, -0.94), [0.92, 0, 0]));
        return;
    }

    if (st === 'demon' || st === 'spade' || st === 'devil') {
        const tipCol = _lighten(base, 0.14);
        group.add(_rotBox(_box(0.09, 0.48, 0.09, base, 0, 0.66, -0.52), [0.48, 0, 0]));
        group.add(_rotBox(_box(0.08, 0.48, 0.08, base, 0, 0.38, -0.78), [0.95, 0, 0]));
        group.add(_rotBox(_box(0.22, 0.22, 0.08, tipCol, 0, 0.30, -1.04), [Math.PI * 0.25, 0, Math.PI * 0.25]));
        return;
    }

    if (st === 'bob' || (st !== 'fluffy' && sc < 0.85)) {
        // Short fluffy bob-puff tail
        _boxes(group, light, [
            [0.3,  0.22, 0.16, 0, 0.7,  -0.52],
            [0.22, 0.14, 0.12, 0, 0.88, -0.5 ],
        ]);
        _boxes(group, base, [
            [0.18, 0.18, 0.12, 0, 0.72, -0.55],
        ]);
        return;
    }

    if (st !== 'fluffy' && sc < 1.2) {
        // Medium — round fluffy tail (cat/fox mid-length)
        _boxes(group, base, [
            [0.22, 0.55, 0.2,  0, 0.7,  -0.52],
            [0.18, 0.38, 0.16, 0, 0.25, -0.72],
        ]);
        _boxes(group, light, [
            [0.16, 0.45, 0.12, 0, 0.68, -0.56],
        ]);
        return;
    }

    // Large — long bushy tail (wolf/fox), sweeps down and back
    _boxes(group, base, [
        [0.24, 0.7,  0.22, 0,  0.75, -0.52],
        [0.2,  0.55, 0.18, 0,  0.22, -0.8 ],
        [0.16, 0.38, 0.14, 0, -0.18, -0.94],
    ]);
    _boxes(group, light, [
        [0.14, 0.55, 0.1,  0, 0.72, -0.56],
        [0.12, 0.38, 0.08, 0, 0.2,  -0.83],
    ]);
}

function _addShoulderPad(color, sc, pos) {
    const pads = [];
    if (pos !== 'right_shoulder' && _limbs.armL) pads.push({ arm: _limbs.armL, side: -1 });
    if (pos !== 'left_shoulder'  && _limbs.armR) pads.push({ arm: _limbs.armR, side: 1 });
    pads.forEach(({ arm, side }) => {
        arm.add(_box(0.58 * sc, 0.22, 0.60 * sc, color,                side * 0.04,  0.02, 0));
        arm.add(_box(0.52 * sc, 0.12, 0.54 * sc, _lighten(color, 0.1), side * 0.04, -0.14, 0));
    });
}

function _addArmorChest(group, color, sc) {
    const fz = _bodyScale.bz * 0.5 + 0.05;
    group.add(_box(0.8  * sc, 0.9  * sc, 0.08, color,                 0, 1.5,  fz));
    group.add(_box(0.35 * sc, 0.35 * sc, 0.06, _lighten(color, 0.15), 0, 1.72, fz + 0.04));
}

function _addGloves(color, pos) {
    const aw = _bodyScale.armW ?? 0.50;
    const targets = [];
    if (pos !== 'right_hand' && _limbs.armL) targets.push({ arm: _limbs.armL, side: -1 });
    if (pos !== 'left_hand'  && _limbs.armR) targets.push({ arm: _limbs.armR, side: 1 });
    targets.forEach(({ arm, side }) => {
        const glove = _box(aw, 0.34, aw, color, side * 0.06, -1.05, 0.03);
        glove.rotation.set(0.05, -side * 0.07, -side * 0.05);
        arm.add(glove);
        arm.add(_box(aw + 0.04, 0.12, aw + 0.04, _lighten(color, 0.12), 0, -0.84, 0));
    });
}

// ─── Tattoos ─────────────────────────────────────────────────────────────

function _addTattoos(group, tattoos, bx, bz) {
    const szMap = { small: 0.22, medium: 0.38, large: 0.58 };
    tattoos.forEach(t => _placeTattoo(group, t.location, t.color ?? '#cc2222', szMap[t.size] ?? 0.38, bx, bz));
}

function _placeTattoo(group, loc, color, sz, bx, bz) {
    const th = 0.05;
    const armX = (_bodyScale.armW ?? 0.5) * 0.5 + 0.02;
    const legX = (_bodyScale.legW ?? 0.44) * 0.5 + 0.02;
    switch (loc) {
        case 'chest':      group.add(_box(sz, sz, th, color, 0, 1.55, bz * 0.5 + 0.04));  break;
        case 'left_arm':   (_limbs.armL ?? group).add(_box(th, sz, sz, color, -armX, -0.5, 0)); break;
        case 'right_arm':  (_limbs.armR ?? group).add(_box(th, sz, sz, color,  armX, -0.5, 0)); break;
        case 'back':       group.add(_box(sz, sz, th, color, 0, 1.55, -(bz * 0.5 + 0.04))); break;
        case 'left_leg':   (_limbs.legL ?? group).add(_box(th, sz * 0.85, sz * 0.6, color, -legX, -0.5, 0.02)); break;
        case 'right_leg':  (_limbs.legR ?? group).add(_box(th, sz * 0.85, sz * 0.6, color,  legX, -0.5, 0.02)); break;
        case 'neck':       group.add(_box(sz * 0.55, sz * 0.4, th, color, 0, 2.12, bz * 0.5 + 0.03)); break;
        case 'face':       (_limbs.headGroup ?? group).add(_box(sz * 0.5, sz * 0.4, th, color, sz * 0.2, 2.68, 0.51)); break;
        case 'lower_back': group.add(_box(sz, sz * 0.5, th, color, 0, 0.9, -(bz * 0.5 + 0.04))); break;
    }
}

// ─── Helpers ─────────────────────────────────────────────────────────────

const _BUILD_ALIASES = {
    thin: 'skinny', slender: 'skinny', lanky: 'skinny', gaunt: 'skinny', wiry: 'skinny',
    petite: 'slim', lean: 'slim',
    buff: 'muscular', athletic: 'muscular', broad: 'muscular', heroic: 'muscular', brawny: 'muscular', jacked: 'muscular',
    bulky: 'stocky', stout: 'stocky', burly: 'stocky',
    chubby: 'fat', heavy: 'fat', rotund: 'fat', obese: 'fat', plump: 'fat', portly: 'fat',
};

const _BUILD_PROFILES = {
    skinny:   { bx: 0.70, bz: 0.44, waistScale: 0.84, bellyDepth: 0,    armW: 0.33, legW: 0.29, headW: 0.90, headH: 1.0,  heightScale: 1.04 },
    slim:     { bx: 0.84, bz: 0.52, waistScale: 0.92, bellyDepth: 0,    armW: 0.40, legW: 0.36, headW: 0.95, headH: 1.0,  heightScale: 1.02 },
    medium:   { bx: 1.0,  bz: 0.62, waistScale: 1.0,  bellyDepth: 0,    armW: 0.50, legW: 0.44, headW: 1.0,  headH: 1.0,  heightScale: 1.0  },
    muscular: { bx: 1.24, bz: 0.70, waistScale: 0.82, bellyDepth: 0,    armW: 0.58, legW: 0.50, headW: 1.02, headH: 1.0,  heightScale: 1.02 },
    stocky:   { bx: 1.22, bz: 0.74, waistScale: 1.06, bellyDepth: 0.10, armW: 0.58, legW: 0.52, headW: 1.05, headH: 0.96, heightScale: 0.95 },
    fat:      { bx: 1.38, bz: 0.86, waistScale: 1.14, bellyDepth: 0.22, armW: 0.64, legW: 0.58, headW: 1.10, headH: 0.96, heightScale: 0.96 },
    tall:     { bx: 0.94, bz: 0.58, waistScale: 0.94, bellyDepth: 0,    armW: 0.46, legW: 0.42, headW: 0.96, headH: 1.02, heightScale: 1.08 },
    short:    { bx: 0.90, bz: 0.58, waistScale: 1.02, bellyDepth: 0.04, armW: 0.46, legW: 0.42, headW: 1.04, headH: 0.98, heightScale: 0.90 },
};

const _SHOULDER_WIDTH_MAP = {
    narrow: 0.84,
    slender: 0.84,
    normal: 1.0,
    standard: 1.0,
    medium: 1.0,
    wide: 1.18,
    broad: 1.18,
    heroic: 1.30,
};

const _HEIGHT_PRESET_MAP = {
    tiny: 0.84,
    mini: 0.84,
    miniature: 0.84,
    short: 0.88,
    compact: 0.88,
    dwarf: 0.88,
    petite: 0.90,
    average: 1.0,
    normal: 1.0,
    medium: 1.0,
    standard: 1.0,
    tall: 1.10,
    lanky: 1.10,
    giant: 1.18,
    towering: 1.18,
};

const _BELLY_PRESET_MAP = {
    flat: 0,
    none: 0,
    lean: 0,
    slim: 0,
    soft: 0.06,
    slight: 0.06,
    chubby: 0.12,
    stocky: 0.12,
    potbelly: 0.22,
    round: 0.22,
    rotund: 0.22,
    heavy: 0.22,
    fat: 0.22,
};

function _normalizeBuild(rawBuild) {
    const key = String(rawBuild ?? 'medium').toLowerCase().trim();
    if (_BUILD_PROFILES[key]) return key;
    if (_BUILD_ALIASES[key]) return _BUILD_ALIASES[key];
    return 'medium';
}

function _normalizeShoulderScale(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) {
        return Math.max(0.75, Math.min(1.36, raw));
    }
    const str = String(raw ?? '').toLowerCase().trim();
    if (!str) return 1.0;
    if (_SHOULDER_WIDTH_MAP[str] !== undefined) return _SHOULDER_WIDTH_MAP[str];
    const parsed = Number(str);
    if (Number.isFinite(parsed)) return Math.max(0.75, Math.min(1.36, parsed));
    return 1.0;
}

function _normalizeHeightScale(raw, fallback) {
    if (raw === undefined || raw === null || raw === '') return fallback;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
        return Math.max(0.80, Math.min(1.20, raw));
    }
    const str = String(raw).toLowerCase().trim();
    if (_HEIGHT_PRESET_MAP[str] !== undefined) return _HEIGHT_PRESET_MAP[str];
    const parsed = Number(str);
    if (Number.isFinite(parsed)) return Math.max(0.80, Math.min(1.20, parsed));
    return fallback;
}

function _normalizeBellyDepth(raw, fallback) {
    if (raw === undefined || raw === null || raw === '') return fallback;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
        return Math.max(0, Math.min(0.24, raw));
    }
    const str = String(raw).toLowerCase().trim();
    if (_BELLY_PRESET_MAP[str] !== undefined) return _BELLY_PRESET_MAP[str];
    const parsed = Number(str);
    if (Number.isFinite(parsed)) return Math.max(0, Math.min(0.24, parsed));
    return fallback;
}

function _buildScale(build, shoulderWidth, overrides = {}) {
    const buildKey = _normalizeBuild(build);
    const prof = _BUILD_PROFILES[buildKey];
    const shoulderScale = _normalizeShoulderScale(shoulderWidth);
    const bellyDepth = _normalizeBellyDepth(overrides?.belly, prof.bellyDepth);
    const heightScale = _normalizeHeightScale(overrides?.height_scale ?? overrides?.height, prof.heightScale);
    const waistScale = bellyDepth >= 0.14 ? Math.max(prof.waistScale, 1 + bellyDepth * 0.55) : prof.waistScale;
    return {
        buildKey,
        ...prof,
        shoulderScale,
        bellyDepth,
        heightScale,
        waistScale,
        hasShell: false,
    };
}

function _hexToLinRgb(hex) {
    if (THREE && (typeof hex !== 'string' || !hex.startsWith('#'))) {
        const c = new THREE.Color(hex);
        return [c.r, c.g, c.b];
    }
    let h = String(hex || '#808080').trim().replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    else if (h.length === 8) h = h.slice(0, 6);
    const n = parseInt(h, 16);
    if (Number.isNaN(n)) return [0.5, 0.5, 0.5];
    const s2l = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return [s2l(((n >> 16) & 255) / 255), s2l(((n >> 8) & 255) / 255), s2l((n & 255) / 255)];
}

function _linRgbToHex(r, g, b) {
    const clamp = v => Math.max(0, Math.min(1, v));
    const l2s = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * (v ** (1 / 2.4)) - 0.055);
    const toByte = v => Math.round(l2s(clamp(v)) * 255).toString(16).padStart(2, '0');
    return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function _lighten(hex, amt) {
    if (amt < 0) return _darken(hex, -amt);
    const [r, g, b] = _hexToLinRgb(hex);
    const [wr, wg, wb] = _hexToLinRgb('#fff6ea');
    const k = Math.min(0.85, Math.max(0, amt) * 1.1);
    const maxCh = Math.max(r, g, b);
    // Preserve chroma on dark tones (e.g. browns) via multiplicative lift;
    // gently blend toward warm highlight #fff6ea without creating neutral grey spots.
    const lift = maxCh > 0.004 ? Math.min(2.2, 1 + k * 2.1) : 1;
    const lr = Math.min(1, r * lift);
    const lg = Math.min(1, g * lift);
    const lb = Math.min(1, b * lift);
    const tWarm = k * (0.28 + 0.72 * maxCh);
    return _linRgbToHex(
        lr + (wr - lr) * tWarm,
        lg + (wg - lg) * tWarm,
        lb + (wb - lb) * tWarm,
    );
}

function _darken(hex, amt) {
    if (amt < 0) return _lighten(hex, -amt);
    const [r, g, b] = _hexToLinRgb(hex);
    const k = Math.min(0.75, Math.max(0, amt) * 1.85);
    const scale = 1 - k;
    return _linRgbToHex(Math.max(0, r * scale), Math.max(0, g * scale), Math.max(0, b * scale));
}

// Blend two colours: t=0 → a, t=1 → b
function _mixColor(a, b, t) {
    const [r1, g1, b1] = _hexToLinRgb(a);
    const [r2, g2, b2] = _hexToLinRgb(b);
    const k = Math.max(0, Math.min(1, t));
    return _linRgbToHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
}

// ─── Drag rotation ────────────────────────────────────────────────────────

function _bindDrag(canvas) {
    canvas.addEventListener('mousedown', e => { _drag.active = true; _drag.lastX = e.clientX; });
    canvas.addEventListener('mousemove', e => {
        if (!_drag.active || !_charGroup) return;
        _charGroup.rotation.y += (e.clientX - _drag.lastX) * 0.012;
        _drag.lastX = e.clientX;
    });
    const stop = () => { _drag.active = false; };
    canvas.addEventListener('mouseup',    stop);
    canvas.addEventListener('mouseleave', stop);
    canvas.addEventListener('touchstart', e => { _drag.active = true; _drag.lastX = e.touches[0].clientX; }, { passive: true });
    canvas.addEventListener('touchmove',  e => {
        if (!_drag.active || !_charGroup) return;
        _charGroup.rotation.y += (e.touches[0].clientX - _drag.lastX) * 0.012;
        _drag.lastX = e.touches[0].clientX;
    }, { passive: true });
    canvas.addEventListener('touchend', stop);
    canvas.addEventListener('wheel', e => {
        e.preventDefault();
        if (!_camera) return;
        const target = _lookTarget ?? new THREE.Vector3(0, 1.35, 0);
        const offset = _camera.position.clone().sub(target);
        const dist   = offset.length();
        if (dist < 0.001) return;
        const nextDist = Math.max(2.5, Math.min(22, dist + e.deltaY * 0.015));
        offset.multiplyScalar(nextDist / dist);
        _camera.position.copy(target).add(offset);
        _camera.lookAt(target);
    }, { passive: false });
}
