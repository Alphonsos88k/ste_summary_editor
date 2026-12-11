/**
 * @module codex-voxel
 * Three.js voxel character renderer for the Character Codex left page — public
 * entry point: scene lifecycle (init/dispose/rebuild), camera presets, render
 * loop and drag/zoom input. Requires Three.js at lib/three.module.min.js (CDN
 * fallback).
 *
 * Accessories are objects: { type, color, size, position }
 * Tattoos are objects:     { location, color, pattern, size }
 * Lighting modes:          "standard" | "warm" | "cool" | "dramatic" | "eerie"
 * Backdrop:                array of 0-2 named or free-text scene elements
 */

import { EXT_PATH } from '../core/constants.js';
import { createDefaultSpec } from './codex-voxel-archetypes.js';
import { buildCharacter } from './codex-voxel-character.js';
import { buildDioramaBackdrop } from './codex-voxel-diorama.js';
import { makeVoxelCtx, setRenderTier, setRimTarget } from './codex-voxel-materials.js';
import { applyCharacterPose } from './codex-voxel-poses.js';
import { CHAR_BASE_Y, THREE, rig, setThree, stageRefs } from './codex-voxel-runtime.js';
import { applyLighting, buildGlow, configureRendererShading, createStageLights, reapplyLighting, resetStageLights, setFogRange, setStageToneMode } from './codex-voxel-stage.js';
import { disposeTextureCaches } from './codex-voxel-textures.js';
export { randomizeSpec } from './codex-voxel-randomize.js';
export { enrichSpecFromNotes } from './codex-voxel-notes.js';

let _renderer      = null;
let _scene         = null;
let _camera        = null;
let _charGroup     = null;
let _backdropGroup = null;
let _animId        = null;
let _autoSpin          = false;
const _drag            = { active: false, lastX: 0 };
let _container     = null;

let _resizeObs     = null;
let _currentSpec   = null;

/** @type {any} */
let _lookTarget    = null;

// ─── Public API ───────────────────────────────────────────────────────────

export async function initVoxel(container, spec) {
    if (!THREE) setThree(await _loadThree());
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

    createStageLights(_scene);
    buildGlow(_scene);

    _renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    // 2× supersampling on top of device pixel ratio (capped 4×): render at
    // double resolution, browser downscales → crisp MC-Dungeons-style edges.
    // Canvas is small, so the fill-rate cost is negligible.
    _renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * 2, 4));
    configureRendererShading(_renderer);
    _renderer.setSize(w, h);
    container.innerHTML = '';
    container.appendChild(_renderer.domElement);

    const activeSpec = spec ?? createDefaultSpec();
    _buildStageContents(activeSpec);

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
    resetStageLights();
    rig.charBaseY          = CHAR_BASE_Y;
    rig.heightScale = 1.0;
    rig.armSplay    = 0;
    _currentSpec   = null;
    _lookTarget    = null;
    stageRefs.gridHelper     = null;
    stageRefs.animatedMeshes = [];
    stageRefs.hasGroundPlate = false;
    rig.limbs = { armL: null, armR: null, legL: null, legR: null, wingL: null, wingR: null, headGroup: null };
    disposeTextureCaches();
    _autoSpin  = false;
}

export function setVoxelSpec(spec) {
    if (!_scene) return;
    if (_charGroup)     { _scene.remove(_charGroup);     _disposeGroup(_charGroup);     }
    if (_backdropGroup) { _scene.remove(_backdropGroup); _disposeGroup(_backdropGroup); }
    _buildStageContents(spec ?? createDefaultSpec());
}

// Build character + diorama for a spec. The tier picks the material path
// (minimum = flat toon, medium/high = soft shading); the rim target keeps the
// scenery's edge glow fainter than the character's.
function _buildStageContents(activeSpec) {
    _currentSpec = activeSpec;
    setRenderTier(activeSpec.tier ?? 'minimum');
    setRimTarget('char');
    _charGroup     = buildCharacter(activeSpec);
    setRimTarget('scene');
    _backdropGroup = buildDioramaBackdrop(activeSpec, makeVoxelCtx(), stageRefs);
    setRimTarget('char');
    _scene.add(_charGroup);
    _scene.add(_backdropGroup);
    applyCharacterPose(_charGroup, rig.limbs, activeSpec, Date.now() * 0.001, rig.charBaseY);
    // After builds so stage visibility rules (grid/shadow) apply to the fresh grid
    applyLighting(_scene, activeSpec?.lighting ?? 'standard');
}

export function setPose(pose) {
    if (!_currentSpec) return;
    _currentSpec = { ..._currentSpec, pose: pose || 'hero' };
    if (_charGroup) applyCharacterPose(_charGroup, rig.limbs, _currentSpec, Date.now() * 0.001, rig.charBaseY);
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

export function defaultSpec() { return createDefaultSpec(); }

// ─── Camera presets ───────────────────────────────────────────────────────

function _setCamera(type) {
    if (!_camera) return;
    // Hero framing: slightly low 3/4 angle looking up at the character,
    // like Minecraft Dungeons cover art — never a flat straight-on mugshot.
    const fitBoost = Math.max(0, (rig.heightScale - 1.1) * 4.5);
    const fitLookY = 1.1 + Math.max(0, (rig.heightScale - 1.0) * 0.85);
    const targets = {
        front:    { pos: [2.4,  0.95, 5.4], look: [0, 1.35, 0] },  // hero 3/4 low angle (default)
        straight: { pos: [0,    1.3,  5.6], look: [0, 1.2,  0] },  // classic head-on
        quarter:  { pos: [-3.2, 1.5,  4.4], look: [0, 1.2,  0] },
        side:     { pos: [5.8,  1.3,  0.6], look: [0, 1.2,  0] },  // profile — belly / chest depth check
        back:     { pos: [-1.5, 1.2, -5.6], look: [0, 1.3,  0] },
        fit:      { pos: [2.8 + fitBoost * 0.25, 1.2 + fitBoost * 0.22, 9.2 + fitBoost], look: [0, fitLookY, 0] },
    };
    const t = targets[type] ?? targets.front;
    _camera.position.set(...t.pos);
    _lookTarget = new THREE.Vector3(...t.look);
    _camera.lookAt(_lookTarget);
    setFogRange(_scene, _camera.position.distanceTo(_lookTarget));
}

// ─── Render loop ──────────────────────────────────────────────────────────

function _loop() {
    _animId = requestAnimationFrame(_loop);
    const t = Date.now() * 0.001;
    if (_charGroup) {
        if (_autoSpin) _charGroup.rotation.y += 0.008;
        applyCharacterPose(_charGroup, rig.limbs, _currentSpec, t, rig.charBaseY);
    }
    for (const item of stageRefs.animatedMeshes) {
        if (!item?.mesh) continue;
        item.mesh.position.y = item.baseY + Math.sin(t * 1.4 + item.phase) * 0.08;
        item.mesh.rotation.y += 0.01;
    }
    if (_renderer && _scene && _camera) _renderer.render(_scene, _camera);
}

export function setStageTone(tone) {
    setStageToneMode(tone);
    if (_scene) reapplyLighting(_scene);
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
        setFogRange(_scene, nextDist);
    }, { passive: false });
}
