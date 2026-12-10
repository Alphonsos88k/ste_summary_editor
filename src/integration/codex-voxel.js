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
const _drag        = { active: false, lastX: 0 };
let _container     = null;
let _lightAmb      = null;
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
    _lightDir  = new THREE.DirectionalLight(0xffffff, 1.2);
    _lightFill = new THREE.DirectionalLight(0x8888ff, 0.3);
    // _lightTop doubles as the RIM light — behind and above the character,
    // the signature edge-glow of Minecraft Dungeons cover art
    _lightTop  = new THREE.DirectionalLight(0xffffff, 0.5);
    _lightDir.position.set(3, 6, 5);
    _lightFill.position.set(-3, 1, -2);
    _lightTop.position.set(-1.5, 5, -6);
    _scene.add(_lightAmb);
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
    _lightDir.shadow.bias = -0.0005;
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
    applyCharacterPose(_charGroup, _limbs, activeSpec, Date.now() * 0.001, _CHAR_BASE_Y);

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
    _lightDir   = null;
    _lightFill  = null;
    _lightTop   = null;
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
    applyCharacterPose(_charGroup, _limbs, activeSpec, Date.now() * 0.001, _CHAR_BASE_Y);
    // After builds so stage visibility rules apply to the fresh grid
    _applyLighting(activeSpec?.lighting ?? 'standard');
}

export function setPose(pose) {
    if (!_currentSpec) return;
    _currentSpec = { ..._currentSpec, pose: pose || 'hero' };
    if (_charGroup) applyCharacterPose(_charGroup, _limbs, _currentSpec, Date.now() * 0.001, _CHAR_BASE_Y);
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
        applyCharacterPose(_charGroup, _limbs, _currentSpec, t, _CHAR_BASE_Y);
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
    //                       bg        amb               dir (key)                   fill                         rim               glow
    // Bright stages: fill light comes from the FRONT (camera side) so the
    // character face never falls into shadow — even, glowing illumination
    bright_warm:  { bright: true,  bg: 0xefe4d0, amb: [0xffffff, 1.0], dir: [0xfff0da, 1.3, [ 3, 6, 5]], fill: [0xffeedd, 0.5, [-2, 2, 5]], rim: [0xffb060, 0.8], glow: 0xfff6e8 },
    bright_cool:  { bright: true,  bg: 0x9fc4e8, amb: [0xf0f6ff, 1.0], dir: [0xffffff, 1.3, [ 3, 6, 5]], fill: [0xe8f2ff, 0.5, [-2, 2, 5]], rim: [0x6fa8ff, 0.9], glow: 0xeaf4ff },
    bright_green: { bright: true,  bg: 0x9ed49a, amb: [0xf0fff0, 1.0], dir: [0xfffbe8, 1.3, [ 3, 6, 5]], fill: [0xf0ffe8, 0.5, [-2, 2, 5]], rim: [0x60cc70, 0.9], glow: 0xeeffe8 },
    bright_pink:  { bright: true,  bg: 0xe4bcc8, amb: [0xfff4f6, 1.0], dir: [0xfff2ea, 1.3, [ 3, 6, 5]], fill: [0xfff0f4, 0.5, [-2, 2, 5]], rim: [0xe07898, 0.9], glow: 0xffeef2 },
    bright_amber: { bright: true,  bg: 0xf0d488, amb: [0xfff8e0, 1.0], dir: [0xffe8b0, 1.35,[ 2, 6, 4]], fill: [0xfff0d0, 0.5, [-2, 2, 5]], rim: [0xff9930, 0.9], glow: 0xfff4d8 },
    dark:         { bright: false, bg: 0x06060c, amb: [0x222233, 0.25], dir: [0xfff4e0, 1.7,  [ 5, 8, 3]], fill: [0x2a34aa, 0.35, [-3, 1.5, 4]], rim: [0x4466ff, 1.8], glow: 0x2a2a5a },
    eerie:        { bright: false, bg: 0x040a04, amb: [0x113311, 0.25], dir: [0x66ff99, 1.0,  [ 1, 6, 2]], fill: [0x441a66, 0.45, [-2.5, 1.5, 4]], rim: [0x33ff88, 1.5], glow: 0x1a4a2a },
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

// 4-step toon gradient — defined shade bands per face instead of 2-tone mush
function _toonGradient() {
    if (_toonGrad) return _toonGrad;
    const data = new Uint8Array([90, 150, 210, 255]);
    _toonGrad = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
    _toonGrad.minFilter = THREE.NearestFilter;
    _toonGrad.magFilter = THREE.NearestFilter;
    _toonGrad.needsUpdate = true;
    return _toonGrad;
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

// Face texture — eyes, brows, nose, mouth painted as pixels on a noise base.
// Anthro variants skip nose/mouth (the geometry muzzle carries those).
function _faceTexture(c, template) {
    const key = `face|${c.skin}|${c.eye}|${c.hair}|${c.hair_style ?? ''}|${template}`;
    if (_texCache.has(key)) return _texCache.get(key);
    const size = 32;
    // Skin is flat — no grain on faces, ever
    const { cv, ctx } = _pixelNoiseCanvas(c.skin, size, key, { coverage: 0 });
    const px = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
    // Hairline — top 1/5 of the head cube is painted hair (the voxel hair
    // attaches onto this base), with stepped fringe notches like an MC skin
    const hairCol = _hairColor(c);
    if ((c.hair_style ?? 'short') !== 'bald') {
        px(0, 0, size, 6, hairCol);
        px(2, 6, 5, 2, hairCol);      // fringe notch left
        px(13, 6, 4, 1, hairCol);     // shallow centre notch
        px(24, 6, 6, 2, hairCol);     // fringe notch right
    }
    // Brows
    px(6, 8, 7, 2, hairCol);
    px(19, 8, 7, 2, hairCol);
    // Eyes: sclera → iris → pupil, inner-biased
    px(6, 11, 7, 5, '#f8f6ef');
    px(19, 11, 7, 5, '#f8f6ef');
    px(8, 11, 3, 5, c.eye);
    px(21, 11, 3, 5, c.eye);
    px(9, 12, 2, 3, '#141210');
    px(21, 12, 2, 3, '#141210');
    if (template !== 'anthro_biped') {
        px(14, 16, 4, 5, _darken(c.skin, 0.07));           // nose
        px(14, 20, 1, 1, _darken(c.skin, 0.16));           // nostril hint
        px(17, 20, 1, 1, _darken(c.skin, 0.16));
        px(12, 24, 8, 2, '#4a2a20');                        // mouth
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
        new THREE.MeshToonMaterial({ color: new THREE.Color(color), gradientMap: _toonGradient() })
    );
    mesh.castShadow    = true;
    mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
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

// ─── Default spec ─────────────────────────────────────────────────────────

function _defaultSpec() {
    return {
        // Stylised mascot default — clean MC-figurine look (target ref):
        // cyan shirt, purple pants, brown hair, green eyes, 3D buckled belt
        template:   'humanoid',
        tier:       'high',
        build:      'medium',
        proportion: 'standard',
        pose:       'hero',
        colors: {
            skin:         '#e8b478',
            hair:         '#6b4423',
            hair_style:   'short',
            facial_hair:  '',
            eye:          '#2e9e4f',
            shirt:        '#35b3cc',
            outfit_style: '',
            pants:        '#6a4a9a',
            shoes:        '#4a2c14',
            shoes_style:  '',
            accent:       '#b8b8b8',
        },
        tattoos:     [],
        accessories: [
            { type: 'belt', color: '#4a2a10', size: 'small' },
        ],
        zones:       {},
        lighting:    'standard',
        backdrop:    [],
    };
}

// Lighter belly fur strip overlaid on torso front — anthro all tiers
function _addBellyZone(g, c, bx, bz) {
    const bellyColor = c.zones?.belly;
    if (!bellyColor) return;
    g.add(_box(bx * 0.65, 0.85, 0.06, bellyColor, 0, _Y.CHEST - 0.1, bz * 0.5 + 0.04));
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

function _addTierSleevesAndCollar(g, c, outfitStyle) {
    const style = (outfitStyle ?? '').toLowerCase();
    const hasFullShell = /open_jacket|coat|jacket|armor|knight|hoodie|tunic/.test(style);
    if (!hasFullShell) {
        const sleeveColor = _lighten(c.shirt, 0.04);
        if (_limbs.armL) _limbs.armL.add(_box(0.52, 0.65, 0.52, sleeveColor, 0, -0.25, 0));
        if (_limbs.armR) _limbs.armR.add(_box(0.52, 0.65, 0.52, sleeveColor, 0, -0.25, 0));
        const collarW = style.includes('suspender') ? 0.34 : 0.85;
        g.add(_box(collarW, 0.12, 0.62, _lighten(c.shirt, 0.2), 0, _Y.COLLAR, 0));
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
    const ctx        = _ctx();

    _limbs = { armL: null, armR: null, legL: null, legR: null, wingL: null, wingR: null, headGroup: null };
    _addBaseBody(g, c, bodyScale, template, tier);

    const headGroup = _limbs.headGroup;
    addVoxelHair(headGroup, c, ctx);
    if (template === 'anthro_biped') {
        _addAnthroFeatures(headGroup, c);
        _addBellyZone(g, c, bodyScale.bx, bodyScale.bz);
    }
    _addFace(headGroup, c, template);
    addVoxelFacialHair(headGroup, c, template, ctx);

    if (tier !== 'minimum') {
        _addTierSleevesAndCollar(g, c, outfitSty);
    }
    addOutfitShells(g, _limbs, { ...active, colors: c, zones }, bodyScale, ctx);

    _applyTierAccessories(g, headGroup, active, c, tier);
    _applyTierTattoosAndCustom(g, active, bodyScale, tier);
    _applyHeadProportion(headGroup, active.proportion);

    g.position.y = _CHAR_BASE_Y;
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
let _bodyScale = { bx: 1.1, bz: 0.6 };

// Head — 1/5 hair band painted around all faces, hair-colour top face,
// painted pixel face on the front (+z). Voxel hair attaches onto this base.
function _addHead(g, c, template) {
    const bald    = (c.hair_style ?? 'short') === 'bald';
    const hairCol = _hairColor(c);
    const bands   = bald ? null : [{ from: 0, to: 0.2, color: hairCol }];
    const sideTex = _skinTexture(c.skin, bands, 'head');
    const topTex  = bald ? sideTex : _skinTexture(hairCol, null, 'headtop');
    const side    = () => _toonMat({ map: sideTex });
    const front   = _toonMat({ map: _faceTexture(c, template) });
    // BoxGeometry material order: +x, -x, +y (top), -y, +z (front), -z
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        [side(), side(), _toonMat({ map: topTex }), side(), front, side()],
    );
    mesh.castShadow    = true;
    mesh.receiveShadow = true;
    mesh.position.set(0, _Y.HEAD, 0);
    g.add(mesh);
}

// Shared base body — Minecraft-biped proportions, limbs in pivot groups for idle animation.
// All surfaces are pixel-textured (noise + painted bands); detail lives in the
// textures, not in extra boxes. _armL/_armR/_legL/_legR animate in _loop.
function _addBaseBody(g, c, bodyScale, template, tier) {
    const { bx, bz } = bodyScale;
    _bodyScale = bodyScale;
    const headGroup = new THREE.Group();
    _addHead(headGroup, c, template);
    g.add(headGroup);
    _limbs.headGroup = headGroup;

    // Torso — shirt texture carries noise, collar, hem, and med/high pattern
    g.add(_texBox(bx, 1.2, bz, _shirtTexture(c, tier), 0, _Y.CHEST, 0));

    // Arms — flat skin; hand is a separate same-colour cube tilted slightly outward
    const armTex    = _skinTexture(c.skin, null, 'arm');
    const shoulderY = _Y.CHEST + 0.6;   // 2.0
    const armX      = bx * 0.5 + 0.26;
    const handTex   = _skinTexture(_lighten(c.skin, 0.08), null, 'hand');

    const armL = new THREE.Group();
    armL.position.set(-armX, shoulderY, 0);
    armL.add(_texBox(0.5, 0.92, 0.5, armTex, 0, -0.46, 0));
    const handL = _texBox(0.47, 0.31, 0.47, handTex, -0.06, -1.05, 0.03);
    handL.rotation.set(0.05, 0.07, 0.05);
    armL.add(handL);
    g.add(armL);
    _limbs.armL = armL;

    const armR = new THREE.Group();
    armR.position.set(armX, shoulderY, 0);
    armR.add(_texBox(0.5, 0.92, 0.5, armTex, 0, -0.46, 0));
    const handR = _texBox(0.47, 0.31, 0.47, handTex, 0.06, -1.05, 0.03);
    handR.rotation.set(0.05, -0.07, -0.05);
    armR.add(handR);
    g.add(armR);
    _limbs.armR = armR;

    // Legs — soft cloth shading + painted cuff; flat shoes (scaled X clears stocky/sneaker overlap)
    const legTex  = _skinTexture(c.pants, [{ from: 0.9, to: 1, color: _darken(c.pants, 0.1) }], 'leg', _CLOTH_NOISE);
    const shoeTex = _skinTexture(c.shoes, null, 'shoe');
    const hipTopY = _Y.HIP + 0.6;    // 0.8
    const legX    = Math.max(0.24, 0.265 * bx);

    const legL = new THREE.Group();
    legL.position.set(-legX, hipTopY, 0);
    legL.add(_texBox(0.42 * bx, 1.2, 0.8 * bz, legTex,  0, -0.6,  0    ));
    legL.add(_texBox(0.48 * bx, 0.28, 0.7,     shoeTex, 0, -1.26, 0.05 ));
    g.add(legL);
    _limbs.legL = legL;

    const legR = new THREE.Group();
    legR.position.set(legX, hipTopY, 0);
    legR.add(_texBox(0.42 * bx, 1.2, 0.8 * bz, legTex,  0, -0.6,  0    ));
    legR.add(_texBox(0.48 * bx, 0.28, 0.7,     shoeTex, 0, -1.26, 0.05 ));
    g.add(legR);
    _limbs.legR = legR;
}

// ─── Anthro body features — added when template === 'anthro_biped' ─────────

function _addAnthroFeatures(g, c) {
    const zones = c.zones ?? {};
    const muzzleColor = zones.face_mask ?? _lighten(c.skin, -0.07);
    g.add(_box(0.46, 0.3, 0.32, muzzleColor, 0, 2.4, 0.56));
    g.add(_box(0.18, 0.11, 0.1, '#1a1210', 0, 2.47, 0.73));
    if ((c.hair_style ?? '').toLowerCase() === 'hooded') return;
    _boxes(g, c.hair, [
        [0.24, 0.34, 0.14, -0.3,  3.28, 0],
        [0.24, 0.34, 0.14,  0.3,  3.28, 0],
        [0.14, 0.2,  0.12, -0.34, 3.54, 0],
        [0.14, 0.2,  0.12,  0.34, 3.54, 0],
    ]);
    const earInner = zones.ear_inner ?? _lighten(c.hair, 0.22);
    _boxes(g, earInner, [
        [0.12, 0.22, 0.05, -0.3, 3.26, 0.08],
        [0.12, 0.22, 0.05,  0.3, 3.26, 0.08],
    ]);
}

// ─── Face features — eyes + nose/nostrils for all tiers ──────────────────

function _addFace(g, c, template) {
    // Eyes/brows/nose/mouth are PAINTED on the head's front-face texture
    // (_faceTexture). Only volume features remain as geometry.
    if (template === 'anthro_biped') {
        // Mouth line under the geometry muzzle (painted face sits behind it)
        g.add(_box(0.16, 0.035, 0.03, _lighten(c.skin, -0.28), 0, 2.27, 0.73));
    } else {
        // Ears — skin blended toward pink, 6% darker than the face
        const earCol = _darken(_mixColor(c.skin, '#e09090', 0.3), 0.06);
        _boxes(g, earCol, [
            [0.08, 0.2, 0.2, -0.53, 2.62, 0],
            [0.08, 0.2, 0.2,  0.53, 2.62, 0],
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

function _renderAccessory(g, headGroup, acc, c, tier) {
    const type   = _accType(acc).toLowerCase();
    const color  = _accColor(acc, c.accent);
    const sc     = _accScale(acc);
    const pos    = typeof acc === 'string' ? '' : (acc.position ?? '');
    const target = _HEAD_ACCESSORIES.has(type) ? headGroup : g;

    if (type === 'wings') { _renderWingsAccessory(g, headGroup, acc, c, tier); return; }
    if (type === 'belt')  { addBeltWithBuckle(g, color, _bodyScale, _ctx()); return; }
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
    _boxes(group, color, [
        [0.28, 0.18, 0.06, -0.22, 2.72, 0.51],
        [0.28, 0.18, 0.06,  0.22, 2.72, 0.51],
        [0.14, 0.05, 0.05,  0,    2.72, 0.51],
    ]);
}

function _addHat(group, c, sc) {
    _boxes(group, c.hair, [
        [1.14 * sc, 0.14,      1.14 * sc, 0, 3.36, 0],
        [0.86 * sc, 0.52 * sc, 0.86 * sc, 0, 3.65, 0],
    ]);
}

function _addCrown(group, color, sc) {
    _boxes(group, color, [
        [0.98 * sc, 0.12,      0.98 * sc,  0,    3.36, 0],
        [0.14,      0.28 * sc, 0.14,      -0.32, 3.50, 0],
        [0.14,      0.36 * sc, 0.14,       0,    3.54, 0],
        [0.14,      0.28 * sc, 0.14,       0.32, 3.50, 0],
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
    const targets = [];
    if (pos !== 'right_hand' && _limbs.armL) targets.push({ arm: _limbs.armL, side: -1 });
    if (pos !== 'left_hand'  && _limbs.armR) targets.push({ arm: _limbs.armR, side: 1 });
    targets.forEach(({ arm, side }) => {
        const glove = _box(0.50, 0.34, 0.50, color, side * 0.06, -1.05, 0.03);
        glove.rotation.set(0.05, -side * 0.07, -side * 0.05);
        arm.add(glove);
        arm.add(_box(0.54, 0.12, 0.54, _lighten(color, 0.12), 0, -0.84, 0));
    });
}

// ─── Tattoos ─────────────────────────────────────────────────────────────

function _addTattoos(group, tattoos, bx, bz) {
    const szMap = { small: 0.22, medium: 0.38, large: 0.58 };
    tattoos.forEach(t => _placeTattoo(group, t.location, t.color ?? '#cc2222', szMap[t.size] ?? 0.38, bx, bz));
}

function _placeTattoo(group, loc, color, sz, bx, bz) {
    const th = 0.05;
    switch (loc) {
        case 'chest':      group.add(_box(sz, sz, th, color, 0, 1.55, bz * 0.5 + 0.04));  break;
        case 'left_arm':   (_limbs.armL ?? group).add(_box(th, sz, sz, color, -0.27, -0.5, 0)); break;
        case 'right_arm':  (_limbs.armR ?? group).add(_box(th, sz, sz, color,  0.27, -0.5, 0)); break;
        case 'back':       group.add(_box(sz, sz, th, color, 0, 1.55, -(bz * 0.5 + 0.04))); break;
        case 'left_leg':   (_limbs.legL ?? group).add(_box(th, sz * 0.85, sz * 0.6, color, -(0.21 * bx + 0.03), -0.5, 0.02)); break;
        case 'right_leg':  (_limbs.legR ?? group).add(_box(th, sz * 0.85, sz * 0.6, color,   0.21 * bx + 0.03,  -0.5, 0.02)); break;
        case 'neck':       group.add(_box(sz * 0.55, sz * 0.4, th, color, 0, 2.12, 0.34)); break;
        case 'face':       (_limbs.headGroup ?? group).add(_box(sz * 0.5, sz * 0.4, th, color, sz * 0.2, 2.68, 0.51)); break;
        case 'lower_back': group.add(_box(sz, sz * 0.5, th, color, 0, 0.9, -(bz * 0.5 + 0.04))); break;
    }
}

// ─── Helpers ─────────────────────────────────────────────────────────────

function _buildScale(build) {
    const s = ({ slim: 0.85, medium: 1, stocky: 1.2, tall: 1, short: 0.9 })[build] ?? 1;
    return { bx: s, bz: 0.62 * (build === 'stocky' ? 1.1 : 1) };
}

function _lighten(hex, amt) {
    const c = new THREE.Color(hex);
    return `#${new THREE.Color(Math.min(c.r + amt, 1), Math.min(c.g + amt, 1), Math.min(c.b + amt, 1)).getHexString()}`;
}

function _darken(hex, amt) {
    const c = new THREE.Color(hex);
    return `#${new THREE.Color(Math.max(c.r - amt, 0), Math.max(c.g - amt, 0), Math.max(c.b - amt, 0)).getHexString()}`;
}

// Blend two colours: t=0 → a, t=1 → b
function _mixColor(a, b, t) {
    return `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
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
