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
let _autoSpin      = false;
let _charBaseY     = _CHAR_BASE_Y;
const _drag        = { active: false, lastX: 0 };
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

    _lightAmb  = new THREE.AmbientLight(0xffffff, 0.15);
    _lightHemi = new THREE.HemisphereLight(0xfff5e4, 0x6e5644, 0.58);
    _lightDir  = new THREE.DirectionalLight(0xffffff, 1.2);
    _lightFill = new THREE.DirectionalLight(0x8888ff, 0.3);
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
    _charBaseY  = _CHAR_BASE_Y;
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
    const targets = {
        front:    { pos: [2.4,  0.95, 5.4], look: [0, 1.35, 0] },  // hero 3/4 low angle (default)
        straight: { pos: [0,    1.3,  5.6], look: [0, 1.2,  0] },  // classic head-on
        quarter:  { pos: [-3.2, 1.5,  4.4], look: [0, 1.2,  0] },
        back:     { pos: [-1.5, 1.2, -5.6], look: [0, 1.3,  0] },
        fit:      { pos: [2.8,  1.2,  9.2], look: [0, 1.1,  0] },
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
    //                       bg        amb                 hemi                                 dir (key)                   fill                         rim               glow
    // Bright stages: soft cream sky / warm earth hemisphere bounce + balanced ambient so highlights stay crisp and sculpted
    bright_warm:  { bright: true,  bg: 0xefe4d0, amb: [0xfff8ee, 0.55], hemi: [0xfff5e4, 0x6e5644, 0.58], dir: [0xfff0da, 1.28, [ 3, 6, 5]], fill: [0xffeedd, 0.44, [-2, 2, 5]], rim: [0xffb060, 0.78], glow: 0xfff6e8 },
    bright_cool:  { bright: true,  bg: 0x9fc4e8, amb: [0xf0f6ff, 0.55], hemi: [0xf4f8ff, 0x626472, 0.58], dir: [0xffffff, 1.28, [ 3, 6, 5]], fill: [0xe8f2ff, 0.44, [-2, 2, 5]], rim: [0x6fa8ff, 0.85], glow: 0xeaf4ff },
    bright_green: { bright: true,  bg: 0x9ed49a, amb: [0xf2fff0, 0.55], hemi: [0xfff6e8, 0x5c6648, 0.58], dir: [0xfffbe8, 1.28, [ 3, 6, 5]], fill: [0xf0ffe8, 0.44, [-2, 2, 5]], rim: [0x60cc70, 0.85], glow: 0xeeffe8 },
    bright_pink:  { bright: true,  bg: 0xe4bcc8, amb: [0xfff4f6, 0.55], hemi: [0xfff4f2, 0x70545a, 0.58], dir: [0xfff2ea, 1.28, [ 3, 6, 5]], fill: [0xfff0f4, 0.44, [-2, 2, 5]], rim: [0xe07898, 0.85], glow: 0xffeef2 },
    bright_amber: { bright: true,  bg: 0xf0d488, amb: [0xfff8e0, 0.55], hemi: [0xfff5e0, 0x6e543c, 0.58], dir: [0xffe8b0, 1.30, [ 2, 6, 4]], fill: [0xfff0d0, 0.44, [-2, 2, 5]], rim: [0xff9930, 0.85], glow: 0xfff4d8 },
    dark:         { bright: false, bg: 0x06060c, amb: [0x222233, 0.18], hemi: [0x445588, 0x1a141e, 0.22], dir: [0xfff4e0, 1.65, [ 5, 8, 3]], fill: [0x2a34aa, 0.35, [-3, 1.5, 4]], rim: [0x4466ff, 1.8], glow: 0x2a2a5a },
    eerie:        { bright: false, bg: 0x040a04, amb: [0x113311, 0.18], hemi: [0x336644, 0x14101a, 0.22], dir: [0x66ff99, 1.0,  [ 1, 6, 2]], fill: [0x441a66, 0.45, [-2.5, 1.5, 4]], rim: [0x33ff88, 1.5], glow: 0x1a4a2a },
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

// Smooth 16-stop warm cel/soft gradient — velvety wrap-around shading without harsh plastic bands
function _toonGradient() {
    if (_toonGrad) return _toonGrad;
    const data = new Uint8Array([
        108, 114, 122, 132,
        145, 160, 174, 188,
        200, 212, 223, 234,
        243, 250, 253, 255,
    ]);
    _toonGrad = new THREE.DataTexture(data, 16, 1, THREE.RedFormat);
    _toonGrad.minFilter = THREE.LinearFilter;
    _toonGrad.magFilter = THREE.LinearFilter;
    _toonGrad.generateMipmaps = false;
    _toonGrad.wrapS = THREE.ClampToEdgeWrapping;
    _toonGrad.wrapT = THREE.ClampToEdgeWrapping;
    _toonGrad.needsUpdate = true;
    return _toonGrad;
}

// Neutral white 32x32 soft-bevel edge texture (1.00 center -> ~0.93 outer 2px border)
// Multiplied by material.color on solid _box cubes for sculpted voxel edges without muddying hues
function _edgeTex() {
    const key = '__edge_bevel__';
    if (_texCache.has(key)) return _texCache.get(key);
    const size = 32;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#f7f7f7';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
    ctx.strokeStyle = '#eeeeee';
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

function _shirtTexture(c, tier = 'high') {
    const usePattern = tier !== 'minimum';
    const patKey = usePattern ? `${c.shirt_pattern ?? ''}|${c.pattern_color ?? ''}` : '';
    const key = `shirt|${c.shirt}|${patKey}`;
    if (_texCache.has(key)) return _texCache.get(key);
    const size = 24;
    const { cv, ctx } = _pixelNoiseCanvas(c.shirt, size, key, _CLOTH_NOISE);
    if (usePattern) _paintShirtPattern(ctx, size, c);
    // Collar (top rows) + hem (bottom rows) painted over the pattern
    ctx.fillStyle = _lighten(c.shirt, 0.18);
    ctx.fillRect(0, 0, size, 2);
    ctx.fillStyle = _darken(c.shirt, 0.1);
    ctx.fillRect(0, size - 2, size, 2);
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
        px(eyeX + 0.5, 13, 6, 1, lashCol);
        px(eyeX, 13.5, 1.5, 1, lashCol);
        px(eyeX + 5.5, 13.5, 1.5, 1, lashCol);
        px(eyeX + 1.5, 12.5, 4, 0.5, _darken(lashCol, 0.1));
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
    if (expression === 'grin' || expression === 'cheerful' || expression === 'wink') {
        px(11.5, 23.5, 9, 3, lip);
        px(12, 24, 8, 2, '#faf6ee');
        px(10.5, 23, 1.5, 1, lip);
        px(20, 23, 1.5, 1, lip);
        if (expression === 'grin') px(14.5, 25, 3, 1, '#c85a5a');
        return;
    }
    if (expression === 'fierce') {
        px(11.5, 23.5, 9, 2.5, '#331814');
        px(12.5, 24, 7, 1.5, '#f5efe4');
        px(14.5, 24, 0.5, 1.5, '#331814');
        px(17, 24, 0.5, 1.5, '#331814');
        px(10.5, 25, 1.5, 1, '#331814');
        px(20, 25, 1.5, 1, '#331814');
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

// 64×64 expressive face texture (px helper scales 2× from 32-grid landmarks).
// Anthro variants skip 2D nose/mouth (carried by the 2-tier 3D muzzle).
function _faceTexture(c, template, expression = 'smirk') {
    const expr = _EXPRESSIONS.includes(expression) ? expression : 'smirk';
    const key = `face64|${c.skin}|${c.eye}|${c.hair}|${c.hair_style ?? ''}|${template}|${expr}`;
    if (_texCache.has(key)) return _texCache.get(key);
    const size = 64;
    const { cv, ctx } = _pixelNoiseCanvas(c.skin, size, key, { coverage: 0 });
    const px = (x, y, w, h, col) => {
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(x * 2), Math.round(y * 2), Math.max(1, Math.round(w * 2)), Math.max(1, Math.round(h * 2)));
    };

    const hairCol = _hairColor(c);
    if ((c.hair_style ?? 'short') !== 'bald') {
        px(0, 0, 32, 6, hairCol);
        px(2, 6, 5, 2, hairCol);
        px(13, 6, 4, 1, hairCol);
        px(24, 6, 6, 2, hairCol);
    }

    // Subtle brow backing behind 3D eyebrow blocks
    const browY = expr === 'fierce' ? 8.5 : 8;
    px(6, expr === 'curious' ? 7 : browY, 7, 1.5, hairCol);
    px(19, browY, 7, 1.5, hairCol);

    // Expressive eyes with 2-tone iris, upper lashes, and specular highlights
    _paintOneEye(px, 6, c, { closed: false, innerBias: 1 });
    _paintOneEye(px, 19, c, { closed: expr === 'wink', innerBias: -1 });

    // Soft rose/warm cheek blush
    const blushAmt = expr === 'fierce' || expr === 'stoic' ? 0.12 : 0.25;
    const blushCol = _mixColor(c.skin, '#e86870', blushAmt);
    px(4.5, 16.5, 4, 1.5, blushCol);
    px(23.5, 16.5, 4, 1.5, blushCol);

    if (template !== 'anthro_biped') {
        px(14.5, 16.5, 3, 4, _darken(c.skin, 0.06));
        px(15, 17, 2, 2.5, _lighten(c.skin, 0.04));
        px(14.5, 20, 0.5, 0.5, _darken(c.skin, 0.16));
        px(17, 20, 0.5, 0.5, _darken(c.skin, 0.16));
        _paintFaceMouth(px, c, expr);
    }

    const tex = _canvasToTexture(cv);
    _texCache.set(key, tex);
    return tex;
}

function _toonMat(opts) {
    return new THREE.MeshToonMaterial({ gradientMap: _toonGradient(), ...opts });
}

// Box with a texture on all faces (torso/limbs — bands wrap consistently)
function _texBox(w, h, d, tex, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), _toonMat({ map: tex }));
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
        new THREE.BoxGeometry(w, h, d),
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

// ─── Curated showcase archetype roster ────────────────────────────────────

const _SHOWCASE_ARCHETYPES = [
    {
        name:       'Woodland Bearded Explorer',
        template:   'humanoid',
        tier:       'high',
        build:      'muscular',
        proportion: 'standard',
        pose:       'hero',
        expression: 'smirk',
        colors: {
            skin:          '#eab580',
            hair:          '#7a4622',
            hair_style:    'short',
            facial_hair:   'full_beard',
            eye:           '#3ca858',
            shirt:         '#3b7a4a',
            shirt_pattern: '',
            pattern_color: '#d8b040',
            outfit_style:  'open_jacket',
            jacket:        '#6e4726',
            pants:         '#4b4238',
            shoes:         '#3e2412',
            shoes_style:   'boots',
            accent:        '#d8a438',
        },
        tattoos:     [],
        accessories: [
            { type: 'cape',    color: '#b83a28', size: 'medium' },
            { type: 'belt',    color: '#4a2a12', size: 'medium' },
            { type: 'lantern', color: '#e69d2c', size: 'medium', position: 'left_hand' },
            { type: 'sword',   color: '#d8a438', size: 'medium', position: 'right_hand' },
        ],
        zones:    {},
        lighting: 'standard',
        backdrop: ['forest'],
    },
    {
        name:       'Autumn Moose Lumberjack',
        template:   'anthro_biped',
        tier:       'high',
        build:      'stocky',
        proportion: 'standard',
        pose:       'relaxed',
        expression: 'cheerful',
        colors: {
            skin:          '#7a4b2a',
            hair:          '#5c361a',
            hair_style:    'short',
            facial_hair:   '',
            eye:           '#d88828',
            shirt:         '#c83228',
            shirt_pattern: 'plaid',
            pattern_color: '#2c1e1c',
            outfit_style:  'suspenders',
            suspenders:    '#4a2e18',
            pants:         '#385478',
            shoes:         '#2a1a10',
            shoes_style:   'hooves',
            accent:        '#d89830',
        },
        tattoos:     [],
        accessories: [
            { type: 'antlers', color: '#c8a66e', size: 'large' },
            { type: 'belt',    color: '#4a2a10', size: 'medium' },
            { type: 'tail',    color: '#6e4222', size: 'small' },
            { type: 'woodaxe', color: '#d8a438', size: 'medium', position: 'right_hand' },
        ],
        zones: {
            belly:     '#d8b68a',
            face_mask: '#8c5a34',
            ear_inner: '#cfa078',
        },
        lighting: 'warm',
        backdrop: ['autumn'],
    },
    {
        name:       'Dungeons Redstone Hero',
        template:   'humanoid',
        tier:       'high',
        build:      'medium',
        proportion: 'standard',
        pose:       'action',
        expression: 'determined',
        colors: {
            skin:          '#f0b984',
            hair:          '#3e2a20',
            hair_style:    'spiky',
            facial_hair:   'stubble',
            eye:           '#38b6ff',
            shirt:         '#3b5898',
            shirt_pattern: '',
            pattern_color: '#d8b040',
            outfit_style:  'armor',
            armor:         '#8a94a6',
            pants:         '#3a3e54',
            shoes:         '#4c2c18',
            shoes_style:   'boots',
            accent:        '#e8384a',
        },
        tattoos:     [],
        accessories: [
            { type: 'cape',         color: '#b82438', size: 'medium' },
            { type: 'shoulder_pad', color: '#7b8598', size: 'medium' },
            { type: 'belt',         color: '#4e2c14', size: 'medium' },
            { type: 'sword',        color: '#ff4858', size: 'medium', position: 'right_hand' },
            { type: 'shield',       color: '#3c68b8', size: 'medium', position: 'left_hand' },
        ],
        zones:    {},
        lighting: 'dramatic',
        backdrop: ['dungeon'],
    },
    {
        name:       'Valkyrie Sky Paladin',
        template:   'humanoid',
        tier:       'high',
        build:      'slim',
        proportion: 'standard',
        pose:       'floating',
        expression: 'cheerful',
        colors: {
            skin:          '#f5c69c',
            hair:          '#e6b84c',
            hair_style:    'flowing',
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
        backdrop: ['clouds', 'castle'],
    },
];

const _RAND_POSES = ['hero', 'action', 'floating', 'relaxed'];
const _RAND_HAIR_STYLES = ['short', 'curly', 'wavy', 'spiky', 'long', 'flowing', 'ponytail', 'bun'];
const _RAND_LIGHTING = ['standard', 'warm', 'cool', 'dramatic'];
const _RAND_ACCENTS = ['#d8a438', '#e84855', '#3bc4a8', '#5299e8', '#e88a28', '#a064e8'];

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

    let idx = Math.floor(rnd() * _SHOWCASE_ARCHETYPES.length);
    if (!hasSeed && idx === _lastRandomIdx) {
        idx = (idx + 1) % _SHOWCASE_ARCHETYPES.length;
    }
    _lastRandomIdx = idx;

    const out = _cloneSpec(_SHOWCASE_ARCHETYPES[idx]);
    out.seed = seedStr;
    out.expression = _EXPRESSIONS[Math.floor(rnd() * _EXPRESSIONS.length)];
    out.pose = _RAND_POSES[Math.floor(rnd() * _RAND_POSES.length)];
    out.lighting = _RAND_LIGHTING[Math.floor(rnd() * _RAND_LIGHTING.length)];

    if (out.colors.hair_style !== 'hooded' && out.colors.hair_style !== 'bald') {
        out.colors.hair_style = _RAND_HAIR_STYLES[Math.floor(rnd() * _RAND_HAIR_STYLES.length)];
    }
    const newAccent = _RAND_ACCENTS[Math.floor(rnd() * _RAND_ACCENTS.length)];
    out.colors.accent = newAccent;
    out.colors.shirt = _mixColor(out.colors.shirt, newAccent, 0.22);
    out.colors.hair = rnd() > 0.5 ? _lighten(out.colors.hair, 0.08) : _darken(out.colors.hair, 0.08);
    if (out.template === 'humanoid' && rnd() > 0.65) {
        const beards = ['', 'stubble', 'goatee', 'beard', 'full_beard'];
        out.colors.facial_hair = beards[Math.floor(rnd() * beards.length)];
    }
    return out;
}

// ─── Natural-language notes parser & spec enrichment ──────────────────────

/** @type {Array<[RegExp, string]>} */
const _NOTE_BUILD_RULES = [
    [/\b(fat|chubby|heavy|rotund|obese|plump|portly)\b/, 'fat'],
    [/\b(stocky|bulky|stout|burly)\b/, 'stocky'],
    [/\b(muscular|buff|athletic|broad|heroic|brawny|jacked)\b/, 'muscular'],
    [/\b(skinny|thin|slender|lanky|gaunt|wiry)\b/, 'skinny'],
    [/\b(slim|petite|lean)\b/, 'slim'],
    [/\b(tall|towering)\b/, 'tall'],
    [/\b(short|compact)\b/, 'short'],
];

const _NOTE_HAIR_STYLES = ['bald', 'hooded', 'braids', 'ponytail', 'bun', 'spiky', 'curly', 'wavy', 'flowing', 'long', 'short'];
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
    red: '#c83434', crimson: '#b82234', blue: '#3a6ec8', navy: '#263e78',
    green: '#388848', emerald: '#2ca05c', gold: '#e0b038', golden: '#e0b038',
    silver: '#a8b4c4', purple: '#7c48b8', violet: '#8c52cc', pink: '#e06894',
    orange: '#e07428', amber: '#d89024', brown: '#6c4222', black: '#24242c',
    white: '#f2f0ea', blonde: '#e6c058', ginger: '#c85828', auburn: '#8a3820',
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

function _applyBuildAndTemplateNotes(out, text, noteAdded) {
    for (const [rx, build] of _NOTE_BUILD_RULES) {
        if (rx.test(text)) { out.build = build; break; }
    }
    if (/\b(chibi|miniature)\b/.test(text)) out.proportion = 'chibi';

    if (/\b(robot|android|cyborg|mech|automaton)\b/.test(text)) {
        out.template = 'robot';
    } else if (/\b(monster|orc|goblin|troll|ogre)\b/.test(text)) {
        out.template = 'monster';
    } else if (/\b(anthro|furry|moose|deer|stag|reindeer|fox|wolf|beastkin|kemonomimi)\b/.test(text)) {
        out.template = 'anthro_biped';
        if (/\b(moose|deer|stag|reindeer)\b/.test(text)) {
            _ensureAccessory(out, { type: 'antlers', color: '#c8a66e', size: 'large' }, noteAdded);
            out.colors.shoes_style = 'hooves';
            if (!out.zones?.belly) out.zones = { ...out.zones, belly: '#d8b68a', face_mask: '#8c5a34' };
        }
        if (/\b(fox|wolf)\b/.test(text)) {
            _ensureAccessory(out, { type: 'tail', color: out.colors.hair, size: 'large' }, noteAdded);
        }
    }
}

function _applyHairAndPatternNotes(out, text) {
    const hairMatch = _NOTE_HAIR_STYLES.find(s => new RegExp(`\\b${s}\\b`).test(text));
    if (hairMatch) out.colors.hair_style = hairMatch;

    /** @type {Array<[RegExp, string]>} */
    const facialMap = [
        [/\b(full_beard|full beard|dwarf beard|long beard)\b/, 'full_beard'],
        [/\b(beard|bearded)\b/, 'beard'],
        [/\b(goatee)\b/, 'goatee'],
        [/\b(mustache|moustache)\b/, 'mustache'],
        [/\b(stubble)\b/, 'stubble'],
    ];
    for (const [rx, kind] of facialMap) {
        if (rx.test(text)) { out.colors.facial_hair = kind; break; }
    }

    if (/\b(plaid|tartan|flannel)\b/.test(text)) out.colors.shirt_pattern = 'plaid';
    else if (/\b(stripes|striped)\b/.test(text)) out.colors.shirt_pattern = 'stripes';
    else if (/\b(checker|checkered)\b/.test(text)) out.colors.shirt_pattern = 'checker';
}

function _applyColorWordNotes(out, text) {
    const colorRx = /\b([a-z]+)\s+(hair|eyes?|shirt|jacket|coat|cape|hoodie|tunic|armor|scarf)\b/g;
    for (const hit of text.matchAll(colorRx)) {
        const hex = _NOTE_COLORS[hit[1]];
        if (!hex) continue;
        const slot = hit[2].replace(/s$/, '');
        if (slot === 'hoodie' || slot === 'tunic' || slot === 'shirt') out.colors.shirt = hex;
        else if (slot === 'jacket' || slot === 'coat') out.colors.jacket = hex;
        else if (slot === 'armor') out.colors.armor = hex;
        else if (slot === 'cape' || slot === 'scarf') out.colors.accent = hex;
        else if (slot in out.colors) out.colors[slot] = hex;
    }
}

function _applyStyleAndExprNotes(out, text) {
    _applyHairAndPatternNotes(out, text);

    for (const [rx, style] of _NOTE_OUTFITS) {
        if (rx.test(text)) { out.colors.outfit_style = style; break; }
    }
    for (const [rx, style] of _NOTE_SHOES) {
        if (rx.test(text)) { out.colors.shoes_style = style; break; }
    }

    _applyColorWordNotes(out, text);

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

function _applyAccessoryNotes(out, text, noteAdded) {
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
        { rx: /\b(belt)\b/, item: { type: 'belt', color: '#4a2a10', size: 'medium' } },
        { rx: /\b(tail)\b/, item: { type: 'tail', color: out.colors.hair, size: 'medium' } },
        { rx: /\b(necklace|amulet|pendant)\b/, item: { type: 'necklace', color: out.colors.accent || '#f0c040', size: 'medium' } },
        { rx: /\b(gloves?|gauntlets?)\b/, item: { type: 'gloves', color: out.colors.shoes || '#3e2412', size: 'medium' } },
        { rx: /\b(shoulder_pad|pauldrons?)\b/, item: { type: 'shoulder_pad', color: out.colors.armor || out.colors.accent || '#7b8598', size: 'medium' } },
        { rx: /\b(sword|blade|katana|greatsword)\b/, item: { type: 'sword', color: out.colors.accent || '#5cc8ff', size: 'medium', position: 'right_hand' } },
        { rx: /\b(woodaxe|battleaxe|hatchet|axe)\b/, item: { type: 'woodaxe', color: out.colors.accent || '#d8a438', size: 'medium', position: 'right_hand' } },
        { rx: /\b(staff|wand|rod|scepter)\b/, item: { type: 'staff', color: out.colors.accent || '#5cc8ff', size: 'medium', position: 'right_hand' } },
        { rx: /\b(shield|buckler)\b/, item: { type: 'shield', color: out.colors.accent || '#3c68b8', size: 'medium', position: 'left_hand' } },
        { rx: /\b(book|tome|grimoire|codex)\b/, item: { type: 'book', color: out.colors.accent || '#8c3228', size: 'medium', position: 'left_hand' } },
        { rx: /\b(lantern|lamp)\b/, item: { type: 'lantern', color: '#e89828', size: 'medium', position: 'left_hand' } },
    ];
    for (const { rx, item } of simpleAcc) {
        if (rx.test(text)) _ensureAccessory(out, item, noteAdded);
    }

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
        _applyBuildAndTemplateNotes(out, text, noteAdded);
        hasExplicitExpr = _applyStyleAndExprNotes(out, text);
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
    'staff', 'wand', 'scepter', 'rod', 'shield', 'buckler',
    'book', 'tome', 'grimoire', 'codex', 'lantern', 'lamp',
]);
const _AXE_ACCESSORIES = new Set(['axe', 'woodaxe', 'hatchet', 'battleaxe']);

function _addTierSleevesAndCollar(g, c, outfitStyle, bodyScale) {
    const style = (outfitStyle ?? '').toLowerCase();
    const hasFullShell = /open_jacket|coat|jacket|armor|knight|hoodie|tunic/.test(style);
    if (!hasFullShell) {
        const sleeveColor = _lighten(c.shirt, 0.04);
        const aw = (bodyScale?.armW ?? 0.50) + 0.025;
        if (_limbs.armL) _limbs.armL.add(_box(aw, 0.65, aw, sleeveColor, 0, -0.25, 0));
        if (_limbs.armR) _limbs.armR.add(_box(aw, 0.65, aw, sleeveColor, 0, -0.25, 0));
        const bx = bodyScale?.bx ?? 1;
        const bz = bodyScale?.bz ?? 0.62;
        const collarW = style.includes('suspender') ? bx * 0.34 : bx * 0.85;
        g.add(_box(collarW, 0.12, bz + 0.01, _lighten(c.shirt, 0.2), 0, _Y.COLLAR, 0));
    }
}

function _buildCharacter(spec) {
    const g          = new THREE.Group();
    const active     = spec ?? _defaultSpec();
    const tier       = active.tier ?? 'minimum';
    const template   = active.template ?? 'humanoid';
    const zones      = active.zones ?? active.colors?.zones ?? {};
    const c          = { ..._defaultSpec().colors, ...(active.colors ?? {}), zones };
    const outfitSty  = (c.outfit_style ?? active.outfit_style ?? '').toLowerCase();
    const hasShell   = tier !== 'minimum' && /open_jacket|coat|jacket|armor|knight|hoodie|tunic/.test(outfitSty);
    const bodyScale  = { ..._buildScale(active.build), hasShell };
    const charBaseY  = -0.90 + 0.60 * bodyScale.heightScale;
    const expression = _resolveExpression(active, c, template);
    const seedKey    = String(active.seed ?? active.name ?? `${c.skin}|${c.hair}|${c.shirt}|${bodyScale.buildKey}|${expression}`);
    const ctx        = _ctx();

    _charBaseY = charBaseY;
    _limbs = { armL: null, armR: null, legL: null, legR: null, wingL: null, wingR: null, headGroup: null };
    _addBaseBody(g, c, bodyScale, { template, tier, expression, outfitSty });

    const headGroup = _limbs.headGroup;
    const hairWrap = new THREE.Group();
    if (bodyScale.headW !== 1 || bodyScale.headH !== 1) {
        hairWrap.scale.set(bodyScale.headW, bodyScale.headH, 1);
        hairWrap.position.y = _Y.HEAD * (1 - bodyScale.headH);
    }
    headGroup.add(hairWrap);

    /** @type {any} */ (addVoxelHair)(hairWrap, c, ctx, tier, seedKey);
    if (template === 'anthro_biped') {
        _addAnthroFeatures(headGroup, c, tier);
        _addBellyZone(g, c, bodyScale);
    }
    _addFace(headGroup, c, template, { tier, expression, bodyScale });
    /** @type {any} */ (addVoxelFacialHair)(hairWrap, c, template, ctx, tier, seedKey);

    if (tier !== 'minimum') {
        _addTierSleevesAndCollar(g, c, outfitSty, bodyScale);
    }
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
    const limit   = _ACC_LIMITS[tier] ?? 2;
    const list    = rawAccs.slice(0, limit).filter(a => tier !== 'minimum' || _SIMPLE_ACCESSORIES.has(_accType(a)));
    list.forEach(a => _renderAccessory(g, headGroup, a, c, tier));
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
let _bodyScale = { buildKey: 'medium', bx: 1, bz: 0.62, waistScale: 1, bellyDepth: 0, armW: 0.5, legW: 0.44, headW: 1, headH: 1, heightScale: 1, hasShell: false };

// Head — 1/5 hair band painted around all faces, hair-colour top face,
// painted pixel face on the front (+z). Voxel hair attaches onto this base.
function _addHead(g, c, template, bodyScale, expression) {
    const bald    = (c.hair_style ?? 'short') === 'bald';
    const hairCol = _hairColor(c);
    const bands   = bald ? null : [{ from: 0, to: 0.2, color: hairCol }];
    const sideTex = _skinTexture(c.skin, bands, 'head');
    const topTex  = bald ? sideTex : _skinTexture(hairCol, null, 'headtop');
    const side    = () => _toonMat({ map: sideTex });
    const front   = _toonMat({ map: _faceTexture(c, template, expression) });
    // BoxGeometry material order: +x, -x, +y (top), -y, +z (front), -z
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(bodyScale.headW, bodyScale.headH, 1),
        [side(), side(), _toonMat({ map: topTex }), side(), front, side()],
    );
    mesh.castShadow    = true;
    mesh.receiveShadow = true;
    mesh.position.set(0, _Y.HEAD, 0);
    g.add(mesh);
}

function _addMuscularPecs(g, c, bx, bz) {
    const pecBase = c.zones?.belly || c.shirt;
    const pecCol = _lighten(pecBase, 0.05);
    const pecShade = _darken(pecBase, 0.07);
    for (const side of [-1, 1]) {
        g.add(_box(bx * 0.36, 0.30, 0.055, pecCol, side * bx * 0.21, 1.73, bz * 0.5 + 0.025));
        g.add(_box(bx * 0.34, 0.05, 0.045, pecShade, side * bx * 0.21, 1.56, bz * 0.5 + 0.022));
    }
}

function _addBellyBlocks(g, c, bodyScale, shirtTex, outfitSty) {
    const { bx, bz, bellyDepth } = bodyScale;
    const isJacket = /open_jacket|coat|jacket/.test(outfitSty);
    const w1 = isJacket ? bx * 0.54 : bx * 0.84;
    const w2 = isJacket ? bx * 0.36 : bx * 0.60;
    const bellyHex = c.zones?.belly;
    const makeStep = (w, h, d, y, z, col) => (col ? _box(w, h, d, col, 0, y, z) : _texBox(w, h, d, shirtTex, 0, y, z));

    g.add(makeStep(w1, 0.56, bellyDepth * 0.75 + 0.04, 1.28, bz * 0.5 + bellyDepth * 0.32, bellyHex));
    if (bellyDepth >= 0.08) {
        const outerCol = bellyHex ? _lighten(bellyHex, 0.04) : null;
        g.add(makeStep(w2, 0.38, bellyDepth * 0.55 + 0.03, 1.24, bz * 0.5 + bellyDepth * 0.70, outerCol));
    }
}

function _addTorso(g, c, bodyScale, opts) {
    const { tier, outfitSty } = opts;
    const { bx, bz, waistScale, bellyDepth, buildKey } = bodyScale;
    const shirtTex = _shirtTexture(c, tier);

    if (waistScale < 0.98) {
        g.add(_texBox(bx, 0.58, bz, shirtTex, 0, 1.71, 0));
        g.add(_texBox(bx * waistScale, 0.618, bz * (0.94 + 0.06 * waistScale), shirtTex, 0, 1.109, 0));
        if (buildKey === 'muscular' && !/armor|knight|open_jacket|coat|jacket/.test(outfitSty)) {
            _addMuscularPecs(g, c, bx, bz);
        }
        return;
    }

    g.add(_texBox(bx, 1.2, bz, shirtTex, 0, _Y.CHEST, 0));
    if (buildKey === 'fat') {
        g.add(_texBox(bx * 1.06, 0.54, bz + 0.02, shirtTex, 0, 1.07, 0));
    }
    if (bellyDepth > 0 && !/armor|knight/.test(outfitSty)) {
        _addBellyBlocks(g, c, bodyScale, shirtTex, outfitSty);
    }
}

// Shared base body — distinct anatomical proportions per build, limbs in pivot groups for idle animation.
function _addBaseBody(g, c, bodyScale, opts) {
    const { template, tier, expression, outfitSty } = opts;
    const { bx, bz, armW, legW, headW, buildKey } = bodyScale;
    _bodyScale = bodyScale;

    const headGroup = new THREE.Group();
    _addHead(headGroup, c, template, bodyScale, expression);
    if (buildKey === 'fat' || buildKey === 'stocky') {
        const jowlTex = _skinTexture(c.skin, null, 'jowl');
        headGroup.add(_texBox(headW + 0.10, 0.26, 0.68, jowlTex, 0, _Y.HEAD - 0.25, 0.04));
    }
    g.add(headGroup);
    _limbs.headGroup = headGroup;

    _addTorso(g, c, bodyScale, { tier, outfitSty });

    // Arms — flat skin; hand is a separate same-colour cube tilted slightly outward
    const armTex    = _skinTexture(c.skin, null, 'arm');
    const shoulderY = _Y.CHEST + 0.6;   // 2.0
    const armX      = bx * 0.5 + armW * 0.5 + 0.02;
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

// ─── Anthro body features — added when template === 'anthro_biped' ─────────

function _addAnthroFeatures(g, c, tier = 'high') {
    const zones = c.zones ?? {};
    const muzzleColor = zones.face_mask ?? _lighten(c.skin, -0.07);
    const bridgeColor = _mixColor(muzzleColor, c.skin, 0.35);

    // 2-tier 3D muzzle (main snout + upper nose bridge + nose pad + flared nostrils)
    g.add(_box(0.48, 0.26, 0.30, muzzleColor, 0, 2.38, 0.56));
    g.add(_box(0.30, 0.13, 0.22, bridgeColor, 0, 2.52, 0.56));
    g.add(_noShadowBox(0.18, 0.11, 0.10, '#1a1210', 0, 2.47, 0.72));
    g.add(_noShadowBox(0.07, 0.07, 0.06, '#2b1c17', -0.095, 2.45, 0.71));
    g.add(_noShadowBox(0.07, 0.07, 0.06, '#2b1c17',  0.095, 2.45, 0.71));
    if (tier !== 'minimum') {
        g.add(_noShadowBox(0.06, 0.03, 0.02, '#4a3c38', -0.03, 2.50, 0.765));
    }

    if ((c.hair_style ?? '').toLowerCase() === 'hooded') return;

    const earInner = zones.ear_inner ?? _lighten(c.hair, 0.22);
    const cuffCol  = _lighten(c.hair, 0.10);
    for (const side of [-1, 1]) {
        g.add(_rotBox(_box(0.24, 0.36, 0.14, c.hair, side * 0.32, 3.28, -0.05), [0, 0, -side * 0.14]));
        g.add(_rotBox(_box(0.14, 0.22, 0.12, c.hair, side * 0.37, 3.55, -0.05), [0, 0, -side * 0.16]));
        // Flared ear cuff tuft
        g.add(_rotBox(_box(0.10, 0.18, 0.16, cuffCol, side * 0.43, 3.24, -0.03), [0, 0, -side * 0.26]));
        g.add(_rotBox(_box(0.12, 0.24, 0.055, earInner, side * 0.32, 3.27, 0.025), [0, 0, -side * 0.14]));
    }
}

// ─── Face features — 3D sculpted nose, eyebrows, mouth relief & layered ears

const _BROW_ANGLES = {
    fierce:     { ly: -0.02, ry: -0.02, lrz: -0.24, rrz:  0.24 },
    determined: { ly: -0.01, ry: -0.01, lrz: -0.12, rrz:  0.12 },
    curious:    { ly:  0.05, ry: -0.01, lrz:  0.14, rrz: -0.05 },
    smirk:      { ly: -0.01, ry:  0.04, lrz: -0.06, rrz: -0.14 },
    cheerful:   { ly:  0.02, ry:  0.02, lrz:  0.10, rrz: -0.10 },
    grin:       { ly:  0.02, ry:  0.02, lrz:  0.10, rrz: -0.10 },
    wink:       { ly:  0.03, ry: -0.02, lrz:  0.12, rrz: -0.10 },
    stoic:      { ly:  0,    ry:  0,    lrz:  0,     rrz:  0    },
};

function _addBrows3D(g, c, expression, headW, headH) {
    const cfg = _BROW_ANGLES[expression] ?? _BROW_ANGLES.stoic;
    const browCol = _darken(_hairColor(c), 0.05);
    const by = _Y.HEAD + 0.25 * headH;
    const bx = 0.21 * headW;
    g.add(_rotBox(_noShadowBox(0.22, 0.055, 0.05, browCol, -bx, by + cfg.ly, 0.522), [0, 0, cfg.lrz]));
    g.add(_rotBox(_noShadowBox(0.22, 0.055, 0.05, browCol,  bx, by + cfg.ry, 0.522), [0, 0, cfg.rrz]));
}

function _addMouthRelief3D(g, c, expression, headH) {
    const facial = (c.facial_hair ?? '').toLowerCase();
    if (facial && facial !== 'none' && facial !== 'stubble') return;
    const yMouth = _Y.HEAD - 0.36 * headH; // ~2.29 at headH=1
    const lipShade = _darken(c.skin, 0.10);

    if (expression === 'grin' || expression === 'cheerful' || expression === 'wink') {
        g.add(_noShadowBox(0.18, 0.038, 0.032, '#f8f4ea', 0, yMouth + 0.045, 0.514));
        g.add(_noShadowBox(0.14, 0.028, 0.028, lipShade,  0, yMouth - 0.01,  0.516));
        return;
    }
    if (expression === 'fierce') {
        g.add(_noShadowBox(0.18, 0.040, 0.032, '#f2ede2', 0, yMouth + 0.045, 0.514));
        g.add(_noShadowBox(0.16, 0.028, 0.028, lipShade,  0, yMouth - 0.01,  0.516));
        return;
    }
    g.add(_noShadowBox(0.12, 0.032, 0.028, lipShade, 0, yMouth, 0.516));
}

function _addFace(g, c, template, opts = {}) {
    const { tier = 'high', expression = 'smirk', bodyScale = { headW: 1, headH: 1 } } = opts;
    const headW = bodyScale?.headW ?? 1;
    const headH = bodyScale?.headH ?? 1;

    _addBrows3D(g, c, expression, headW, headH);

    if (template === 'anthro_biped') {
        const muzzleCol = c.zones?.face_mask ?? _lighten(c.skin, -0.07);
        g.add(_box(0.34, 0.08, 0.22, _darken(muzzleCol, 0.08), 0, 2.23, 0.54));
        g.add(_noShadowBox(0.22, 0.036, 0.032, _darken(c.skin, 0.32), 0, 2.275, 0.715));
        if (expression === 'grin' || expression === 'cheerful' || expression === 'fierce') {
            g.add(_noShadowBox(0.045, 0.042, 0.03, '#f8f4ea', -0.08, 2.265, 0.718));
            g.add(_noShadowBox(0.045, 0.042, 0.03, '#f8f4ea',  0.08, 2.265, 0.718));
        }
        return;
    }

    // Protruding 3D voxel nose (non-shadow-casting to avoid mustache/lip stripes)
    const noseCol = _mixColor(_darken(c.skin, 0.05), '#e08878', 0.14);
    g.add(_noShadowBox(0.13, 0.16, 0.075, noseCol, 0, _Y.HEAD - 0.08 * headH, 0.525));

    if (tier !== 'minimum') {
        _addMouthRelief3D(g, c, expression, headH);
    }

    // 2-part layered 3D ears (outer ear + inner shaded cup at medium/high)
    const earCol = _darken(_mixColor(c.skin, '#e09090', 0.3), 0.06);
    const earX = headW * 0.5 + 0.03;
    const earY = _Y.HEAD - 0.03 * headH;
    _boxes(g, earCol, [
        [0.08, 0.22, 0.20, -earX, earY, 0],
        [0.08, 0.22, 0.20,  earX, earY, 0],
    ]);
    if (tier !== 'minimum') {
        const innerCol = _darken(earCol, 0.12);
        const cupX = headW * 0.5 + 0.056;
        _boxes(g, innerCol, [
            [0.045, 0.13, 0.11, -cupX, earY, 0.015],
            [0.045, 0.13, 0.11,  cupX, earY, 0.015],
        ]);
    }
}

function _renderCustomParts(g, parts = [], limit = 24) {
    const rad = deg => (Number(deg) || 0) * Math.PI / 180;
    parts.slice(0, limit).forEach(p => {
        const rot = (p.rx || p.ry || p.rz) ? [rad(p.rx), rad(p.ry), rad(p.rz)] : undefined;
        g.add(_rotBox(_box(p.w, p.h, p.d, p.color, p.x, p.y, p.z), rot));
    });
}

// ─── Accessory dispatcher ─────────────────────────────────────────────────

function _hairColor(c) { return _darken(c.hair || '#6b4423', 0.14); }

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

function _addAxeProp(limbs, acc, c) {
    const accObj = typeof acc === 'object' && acc !== null ? acc : null;
    const pos = accObj?.position || '';
    const useLeft = pos === 'left_hand';
    const arm = useLeft ? limbs?.armL : limbs?.armR;
    if (!arm) return;

    const side = useLeft ? -1 : 1;
    const sc = _accScale(acc);
    const accentCol = _accColor(acc, c.accent) || '#d8a438';
    const prop = new THREE.Group();
    prop.position.set(side * 0.06, -1.05, 0.22);
    prop.rotation.set(1.12, 0, side * -0.05);

    // Wooden haft + grip + pommel
    prop.add(_box(0.08 * sc, 1.16 * sc, 0.08 * sc, '#5c381c', 0, 0.28 * sc, 0));
    prop.add(_box(0.105 * sc, 0.22 * sc, 0.105 * sc, '#2a1a12', 0, 0, 0));
    prop.add(_box(0.11 * sc, 0.08 * sc, 0.11 * sc, '#38200e', 0, -0.28 * sc, 0));

    // Socket collar + accent trim + stepped steel/beveled woodaxe blade
    prop.add(_box(0.13 * sc, 0.15 * sc, 0.14 * sc, '#48505c', 0, 0.70 * sc, 0));
    prop.add(_box(0.08 * sc, 0.09 * sc, 0.08 * sc, '#8a96a8', 0, 0.84 * sc, 0));
    prop.add(_box(0.065 * sc, 0.24 * sc, 0.18 * sc, '#707c8e', 0, 0.68 * sc, 0.13 * sc));
    prop.add(_box(0.052 * sc, 0.34 * sc, 0.12 * sc, '#b6c2d4', 0, 0.65 * sc, 0.25 * sc));
    prop.add(_box(0.036 * sc, 0.36 * sc, 0.05 * sc, '#eef4fc', 0, 0.64 * sc, 0.315 * sc));
    prop.add(_box(0.072 * sc, 0.08 * sc, 0.08 * sc, accentCol, 0, 0.70 * sc, 0.12 * sc));

    arm.add(prop);
}

function _renderAccessory(g, headGroup, acc, c, tier) {
    const type   = _accType(acc).toLowerCase();
    const color  = _accColor(acc, c.accent);
    const sc     = _accScale(acc);
    const pos    = typeof acc === 'string' ? '' : (acc.position ?? '');
    const target = _HEAD_ACCESSORIES.has(type) ? headGroup : g;

    if (type === 'wings') { _renderWingsAccessory(g, headGroup, acc, c, tier); return; }
    if (type === 'belt')  { addBeltWithBuckle(g, color, _bodyScale, _ctx()); return; }
    if (_AXE_ACCESSORIES.has(type)) {
        if (tier !== 'minimum') _addAxeProp(_limbs, acc, c);
        return;
    }
    if (_PROP_ACCESSORIES.has(type)) {
        if (tier !== 'minimum') addVoxelProp(_limbs, acc, c, _ctx());
        return;
    }

    _renderStandardAccessory(target, { type, color, sc, pos, c, tier });
}

function _renderStandardAccessory(target, opt) {
    const { type, color, sc, pos, c, tier } = opt;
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
        case 'tail':         _addTail(target, color || c.hair, sc);                      break;
        case 'shoulder_pad': _addShoulderPad(color, sc, pos);                            break;
        case 'armor_chest':  if (tier !== 'minimum' && !_bodyScale.hasShell) _addArmorChest(target, color, sc); break;
        case 'gloves':       if (tier === 'high')    _addGloves(color, pos);             break;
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

function _addTail(group, color, sc = 1) {
    const light = _lighten(color, 0.28);
    if (sc < 0.85) {
        // Small — short deer/reindeer bob: wide fluffy puff
        _boxes(group, light, [
            [0.3,  0.22, 0.16, 0,     0.7,  -0.52],
            [0.22, 0.14, 0.12, 0,     0.88, -0.5 ],
        ]);
        _boxes(group, color, [
            [0.18, 0.18, 0.12, 0,     0.72, -0.55],
        ]);
    } else if (sc < 1.2) {
        // Medium — round fluffy tail (cat/fox mid-length)
        _boxes(group, color, [
            [0.22, 0.55, 0.2,  0,     0.7,  -0.52],
            [0.18, 0.38, 0.16, 0,     0.25, -0.72],
        ]);
        _boxes(group, light, [
            [0.16, 0.45, 0.12, 0,     0.68, -0.56],
        ]);
    } else {
        // Large — long bushy tail (wolf/fox), sweeps down and back
        _boxes(group, color, [
            [0.24, 0.7,  0.22, 0,     0.75, -0.52],
            [0.2,  0.55, 0.18, 0,     0.22, -0.8 ],
            [0.16, 0.38, 0.14, 0,    -0.18, -0.94],
        ]);
        _boxes(group, light, [
            [0.14, 0.55, 0.1,  0,     0.72, -0.56],
            [0.12, 0.38, 0.08, 0,     0.2,  -0.83],
        ]);
    }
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

function _normalizeBuild(rawBuild) {
    const key = String(rawBuild ?? 'medium').toLowerCase().trim();
    if (_BUILD_PROFILES[key]) return key;
    if (_BUILD_ALIASES[key]) return _BUILD_ALIASES[key];
    return 'medium';
}

function _buildScale(build) {
    const buildKey = _normalizeBuild(build);
    return { buildKey, ..._BUILD_PROFILES[buildKey], hasShell: false };
}

function _hexToLinRgb(hex) {
    if (THREE && (typeof hex !== 'string' || !hex.startsWith('#'))) {
        const c = new THREE.Color(hex);
        return [c.r, c.g, c.b];
    }
    let h = String(hex || '#808080').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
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
    const [r, g, b] = _hexToLinRgb(hex);
    return _linRgbToHex(r + amt, g + amt, b + amt);
}

function _darken(hex, amt) {
    const [r, g, b] = _hexToLinRgb(hex);
    return _linRgbToHex(r - amt, g - amt, b - amt);
}

// Blend two colours: t=0 → a, t=1 → b
function _mixColor(a, b, t) {
    const [r1, g1, b1] = _hexToLinRgb(a);
    const [r2, g2, b2] = _hexToLinRgb(b);
    return _linRgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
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
