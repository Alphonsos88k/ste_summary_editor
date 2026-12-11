/**
 * @module codex-voxel-diorama
 * buildDioramaBackdrop(): parses the spec backdrop (or picks one from the
 * lighting), dispatches each element to its scene builder and adds ambient
 * floating motes.
 */

import { stageIsBright } from './codex-voxel-stage.js';
import { addAutumnDiorama, addBasePlate, addCastleDiorama, addCaveDiorama, addCloudsDiorama, addDungeonDiorama, addForestDiorama, addLakeDiorama, addThemedGenericDiorama, dioramaColors, isSkyOnlyElement } from './codex-voxel-diorama-scenes.js';

/** @typedef {import('./codex-voxel-outfit-kit.js').VoxelCtx} VoxelCtx */
/** @typedef {import('./codex-voxel-outfit-kit.js').StageRefs} StageRefs */

// ─── 3D Diorama Base-Plate & Scene Props ──────────────────────────────────

/**
 * Normalize spec.backdrop into 0–2 non-empty lowercase element strings.
 * @param {unknown} rawBackdrop
 * @returns {string[]}
 */
function _parseBackdropNames(rawBackdrop) {
    let rawList = [];
    if (Array.isArray(rawBackdrop)) {
        rawList = rawBackdrop.slice(0, 2);
    } else if (rawBackdrop) {
        rawList = [String(rawBackdrop)];
    }
    return rawList
        .map(r => String(r).toLowerCase().trim())
        .filter(n => n && n !== 'none' && n !== 'floor');
}

/**
 * Render a named or free-text diorama scene element onto the diorama group.
 * @param {any} group
 * @param {string} name
 * @param {VoxelCtx} ctx
 * @param {StageRefs} stageRefs
 */
function _renderSceneTheme(group, name, ctx, stageRefs) {
    if (name === 'forest') {
        addForestDiorama(group, ctx);
    } else if (name === 'autumn' || name === 'fall') {
        addAutumnDiorama(group, ctx, stageRefs);
    } else if (name === 'castle') {
        addCastleDiorama(group, ctx);
    } else if (name === 'dungeon') {
        addDungeonDiorama(group, ctx, stageRefs);
    } else if (name === 'lake') {
        addLakeDiorama(group, ctx);
    } else if (name === 'cave') {
        addCaveDiorama(group, ctx);
    } else if (name === 'clouds' || name === 'sky') {
        addCloudsDiorama(group, false, ctx);
    } else if (isSkyOnlyElement(name)) {
        addCloudsDiorama(group, true, ctx);
    } else {
        addThemedGenericDiorama(group, name, ctx);
    }
}

const _AUTO_BACKDROP_BY_LIGHTING = {
    dramatic: 'dungeon',
    eerie: 'cave',
    warm: 'autumn',
    cool: 'lake',
};

const _MOTE_THEMES = [
    { rx: /dungeon|fire|lava|volcano|hell|inferno/, cols: ['#ff8820', '#ffb830', '#ff5818'], flat: false },
    { rx: /cave|magic|arcane|myst|eerie/, cols: ['#66ffaa', '#a878ff', '#88ffee'], flat: false },
    { rx: /lake|ocean|sea|river|beach|water|ice|snow/, cols: ['#88e8ff', '#c8f4ff', '#68c8f0'], flat: false },
    { rx: /forest|field|meadow|outdoor|plain/, cols: ['#d8f488', '#f8d868', '#f2a8b8'], flat: true },
    { rx: /castle|gold|throne|palace|royal/, cols: ['#ffe070', '#f4c040', '#fff0a8'], flat: false },
];

/**
 * Pick a default diorama scene matching the lighting preset for medium/high tiers.
 * @param {Record<string, any>} spec
 * @returns {string[]}
 */
function _autoBackdropForLighting(spec) {
    const lighting = (spec?.lighting ?? 'standard').toLowerCase();
    return [_AUTO_BACKDROP_BY_LIGHTING[lighting] ?? 'forest'];
}

/**
 * Spawn 6 ambient floating light motes, ember sparks, or falling petals on high-tier dioramas.
 * @param {any} group
 * @param {string[]} names
 * @param {VoxelCtx} ctx
 * @param {StageRefs} stageRefs
 */
function _addAmbientFloatingMotes(group, names, ctx, stageRefs) {
    if (names.some(n => n === 'autumn' || n === 'fall')) return;
    const joined = names.join(' ');
    const theme = _MOTE_THEMES.find(t => t.rx.test(joined))
        ?? { cols: ['#ffe89a', '#a8e4ff', '#ffd080'], flat: false };

    /** @type {Array<[number, number, number]>} */
    const spots = [
        [-1.55, 1.15, 0.75],
        [1.65, 1.75, -0.45],
        [-1.35, 2.25, -1.1],
        [1.85, 0.95, 0.95],
        [1.25, 2.45, -1.3],
        [-1.85, 1.55, -0.55],
    ];
    spots.forEach(([x, y, z], i) => {
        const col = theme.cols[i % theme.cols.length];
        const raw = theme.flat
            ? ctx.box(0.11, 0.035, 0.09, col, x, y, z)
            : ctx.glowBox(0.075, 0.075, 0.075, col, x, y, z, { intensity: 1.25, halo: true });
        const mote = ctx.rotBox(raw, [0.28, i * 0.8, 0.22]);
        group.add(mote);
        stageRefs?.animatedMeshes?.push({ mesh: mote, baseY: y, phase: i * 1.05 });
    });
}

/**
 * Build either a ground grid (minimum) or a bevel-edged 3D diorama
 * base-plate with corner props and optional animated elements.
 * @param {Record<string, any>} spec
 * @param {VoxelCtx} ctx
 * @param {StageRefs} stageRefs
 * @returns {any}
 */
export function buildDioramaBackdrop(spec, ctx, stageRefs) {
    if (stageRefs) {
        stageRefs.gridHelper = null;
        stageRefs.animatedMeshes = [];
        stageRefs.hasGroundPlate = false;
    }

    const group = new ctx.THREE.Group();
    const tier = spec?.tier ?? 'minimum';

    if (tier === 'minimum') {
        const grid = new ctx.THREE.GridHelper(8, 8, 0x484848, 0x303030);
        grid.position.y = -0.9;
        group.add(grid);
        if (stageRefs) stageRefs.gridHelper = grid;
        return group;
    }

    const parsedNames = _parseBackdropNames(spec?.backdrop);
    const names = parsedNames.length > 0 ? parsedNames : _autoBackdropForLighting(spec);

    const groundName = names.find(n => !isSkyOnlyElement(n));
    const hasGroundPlate = Boolean(groundName);
    if (stageRefs) stageRefs.hasGroundPlate = hasGroundPlate;
    if (groundName) {
        addBasePlate(group, dioramaColors(groundName), ctx);
    }

    for (const name of names) {
        _renderSceneTheme(group, name, ctx, stageRefs);
    }
    if (tier === 'high') {
        _addAmbientFloatingMotes(group, names, ctx, stageRefs);
    }
    _softenScenery(group, stageIsBright(spec?.lighting ?? 'standard'));

    return group;
}

const _SOFT_HSL = { h: 0, s: 0, l: 0 };

/**
 * Pastel pass over the diorama so it frames the character instead of
 * competing with it: desaturate and lift dark tones toward a soft mid-light
 * (the "mini creative outlook" look) — strongly on bright stages, gently on
 * dark ones. Emissive props keep their glow colour.
 * @param {any} group
 * @param {boolean} bright
 */
function _softenScenery(group, bright) {
    const target = bright ? 0.64 : 0.36;
    const lift = bright ? 0.38 : 0.14;
    const sat = bright ? 0.7 : 0.82;
    group.traverse(obj => {
        const mat = obj.material;
        if (!obj.isMesh || !mat?.color) return;
        if (mat.emissive && mat.emissive.getHex() !== 0) return;
        mat.color.getHSL(_SOFT_HSL);
        const l = _SOFT_HSL.l + (target - _SOFT_HSL.l) * lift;
        mat.color.setHSL(_SOFT_HSL.h, _SOFT_HSL.s * sat, Math.min(0.86, l));
    });
}
