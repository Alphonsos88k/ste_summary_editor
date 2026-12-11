/**
 * @module codex-voxel-diorama-scenes
 * Diorama scene builders: ground themes and base plate, voxel trees, and the
 * forest, autumn, castle, dungeon, lake, cave, city, clouds, crystal and
 * generic themed dioramas.
 */

/** @typedef {import('./codex-voxel-outfit-kit.js').VoxelCtx} VoxelCtx */
/** @typedef {import('./codex-voxel-outfit-kit.js').StageRefs} StageRefs */

const _SKY_ONLY = new Set(['clouds', 'sky', 'void', 'dark', 'abyss', 'shadow']);

const _AUTUMN_PALETTE = ['#c83c18', '#e07020', '#e8a020'];

const _GROUND_THEMES = [
    { rx: /castle|dungeon|stone|ruin/, top: '#64605c', rim: '#3d3937', accent: '#7c7872' },
    { rx: /autumn|fall/, top: '#7a5c32', rim: '#4c341a', accent: '#a85a24' },
    { rx: /forest|field|meadow|outdoor|plain/, top: '#527c38', rim: '#3c5228', accent: '#689448' },
    { rx: /lake|ocean|sea|river|beach|water/, top: '#b8a868', rim: '#7e6e42', accent: '#cbb876' },
    { rx: /cave/, top: '#3a383c', rim: '#242228', accent: '#4c4a50' },
    { rx: /city|urban|downtown|street|neon|night/, top: '#343844', rim: '#20222a', accent: '#4d5262' },
    { rx: /fire|lava|volcano|hell|inferno/, top: '#3e2624', rim: '#241212', accent: '#d84a18' },
    { rx: /ice|snow|frozen|tundra|arctic/, top: '#b8d4e4', rim: '#688aa4', accent: '#dceef8' },
    { rx: /magic|arcane|myst/, top: '#3e2e5c', rim: '#24183c', accent: '#9854e8' },
    { rx: /gold|throne|palace|royal/, top: '#7a6228', rim: '#4c3a14', accent: '#d8b040' },
];

/**
 * Check whether a scene string consists strictly of sky/void keywords.
 * @param {string} name
 * @returns {boolean}
 */
export function isSkyOnlyElement(name) {
    if (_SKY_ONLY.has(name)) return true;
    const tokens = name.split(/\s+/).filter(Boolean);
    return tokens.length > 0 && tokens.every(tok => _SKY_ONLY.has(tok));
}

/**
 * Resolve top, rim, and tile accent colors for a ground theme keyword.
 * @param {string} name
 * @returns {{ top: string, rim: string, accent: string }}
 */
export function dioramaColors(name) {
    for (const theme of _GROUND_THEMES) {
        if (theme.rx.test(name)) return theme;
    }
    return { top: '#4a4c56', rim: '#2c2e36', accent: '#606472' };
}

/**
 * Build the bevel-edged 3D diorama base-plate with top surface at y = -0.90.
 * @param {any} group
 * @param {{ top: string, rim: string, accent: string }} palette
 * @param {VoxelCtx} ctx
 */
export function addBasePlate(group, palette, ctx) {
    // Top plate (top plane strictly at y = -0.90)
    group.add(ctx.box(5.4, 0.24, 4.8, palette.top, 0, -1.02, 0));
    // Chamfered darker earth/stone base rim overlapping top plate (maxY = -1.138 vs -1.140)
    group.add(ctx.box(5.7, 0.22, 5.1, palette.rim, 0, -1.248, 0));

    // Stepped bevel trim collar + chunky corner accent blocks + outer corner tiles
    const cornerDark = ctx.darken(palette.rim, 0.08);
    const tileCols = [palette.accent, ctx.darken(palette.top, 0.08)];
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            group.add(ctx.box(0.62, 0.16, 0.62, cornerDark, sx * 2.55, -1.13, sz * 2.25));
            group.add(ctx.box(0.42, 0.035, 0.42, tileCols[0], sx * 2.25, -0.8825, sz * 1.95));
            group.add(ctx.box(0.3, 0.024, 0.3, tileCols[1], sx * 1.72, -0.888, sz * 2.08));
        }
    }
}

/**
 * Build a chunky layered voxel tree resting on y = -0.90.
 * @param {any} group
 * @param {{ x: number, z: number, trunkH: number, palette: string[], bark: string }} cfg
 * @param {VoxelCtx} ctx
 */
function _addVoxelTree(group, cfg, ctx) {
    const { x, z, trunkH, palette, bark } = cfg;
    const trunkTop = -0.76 + trunkH;
    group.add(ctx.box(0.54, 0.14, 0.54, bark, x, -0.832, z));
    group.add(ctx.box(0.36, trunkH, 0.36, bark, x, -0.76 + trunkH * 0.5, z));
    group.add(ctx.box(1.26, 0.56, 1.26, palette[0], x, trunkTop + 0.14, z));
    group.add(ctx.box(0.94, 0.52, 0.94, palette[1], x, trunkTop + 0.62, z));
    group.add(ctx.box(0.56, 0.42, 0.56, palette[2], x, trunkTop + 1.02, z));
}

/**
 * Add forest trees at corners plus voxel grass and flower tufts.
 * @param {any} group
 * @param {VoxelCtx} ctx
 */
export function addForestDiorama(group, ctx) {
    const greens = ['#2d6a2d', '#3a7e34', '#1e4e1e'];
    _addVoxelTree(group, { x: -2.1, z: -1.7, trunkH: 1.02, palette: greens, bark: '#5c3a1e' }, ctx);
    _addVoxelTree(group, { x: 2.1, z: -1.7, trunkH: 1.16, palette: greens, bark: '#5c3a1e' }, ctx);
    _addVoxelTree(group, { x: -1.5, z: 1.4, trunkH: 0.64, palette: greens, bark: '#5c3a1e' }, ctx);

    /** @type {Array<[number, number, string]>} */
    const tufts = [
        [-2.2, 0.55, '#e85060'],
        [2.1, 0.95, '#f0d040'],
        [1.75, -0.85, '#70a8e8'],
        [-1.15, -1.95, '#f08840'],
    ];
    for (const [tx, tz, flowerCol] of tufts) {
        group.add(ctx.box(0.18, 0.14, 0.18, '#3d742b', tx, -0.831, tz));
        group.add(ctx.box(0.1, 0.12, 0.1, '#4c8e36', tx + 0.08, -0.815, tz - 0.06));
        group.add(ctx.box(0.12, 0.1, 0.12, flowerCol, tx, -0.71, tz));
    }
}

/**
 * Add autumn trees, ground leaf scatter, and 6 gently floating voxel leaves.
 * @param {any} group
 * @param {VoxelCtx} ctx
 * @param {StageRefs} stageRefs
 */
export function addAutumnDiorama(group, ctx, stageRefs) {
    const trees = [
        { x: -2.1, z: -1.7, trunkH: 1.02, idx: 0 },
        { x: 2.1, z: -1.7, trunkH: 1.12, idx: 1 },
        { x: -1.5, z: 1.4, trunkH: 0.66, idx: 2 },
    ];
    for (const t of trees) {
        const cap = _AUTUMN_PALETTE[t.idx % _AUTUMN_PALETTE.length];
        const pal = [cap, ctx.lighten(cap, 0.08), ctx.darken(cap, 0.08)];
        _addVoxelTree(group, { x: t.x, z: t.z, trunkH: t.trunkH, palette: pal, bark: '#4a2e14' }, ctx);
    }

    /** @type {Array<[string, number, number, number]>} */
    const scatter = [
        ['#d86020', -1.8, 0.55, 0.3],
        ['#b83018', -0.95, 1.85, -0.4],
        ['#e8a020', 1.4, 1.5, 0.7],
        ['#d86020', 1.95, 0.4, 0.2],
        ['#b83018', 1.6, -1.1, -0.5],
        ['#e8a020', -1.25, -1.9, 0.8],
    ];
    for (const [col, lx, lz, ry] of scatter) {
        group.add(ctx.rotBox(ctx.box(0.22, 0.03, 0.18, col, lx, -0.884, lz), [0, ry, 0]));
    }

    /** @type {Array<[string, number, number, number]>} */
    const floating = [
        ['#d86020', -1.45, 1.35, 0.55],
        ['#e8a020', 1.55, 1.85, -0.35],
        ['#b83018', -1.25, 2.35, -1.05],
        ['#e8a020', 1.85, 1.1, 0.95],
        ['#d86020', 1.1, 2.55, -1.25],
        ['#b83018', -1.9, 1.75, -0.65],
    ];
    floating.forEach(([col, x, y, z], i) => {
        const leaf = ctx.rotBox(ctx.box(0.16, 0.04, 0.14, col, x, y, z), [0.22, i * 0.7, 0.18]);
        group.add(leaf);
        stageRefs?.animatedMeshes?.push({ mesh: leaf, baseY: y, phase: i * 1.05 });
    });
}

/**
 * Add stepped stone corner castle battlements/turrets and rear banner poles.
 * @param {any} group
 * @param {VoxelCtx} ctx
 */
export function addCastleDiorama(group, ctx) {
    const stone = '#5a544e';
    const stoneDark = '#443f3b';
    const stoneLight = '#6e6860';

    for (const side of [-1, 1]) {
        const tx = side * 2.15;
        const tz = -1.8;
        // Stepped turret base, shaft, corbel, and 4 corner merlons
        group.add(ctx.box(1.08, 0.32, 1.08, stoneDark, tx, -0.742, tz));
        group.add(ctx.box(0.86, 1.78, 0.86, stone, tx, 0.3, tz));
        group.add(ctx.box(1.02, 0.2, 1.02, stoneLight, tx, 1.28, tz));
        for (const mx of [-0.36, 0.36]) {
            for (const mz of [-0.36, 0.36]) {
                group.add(ctx.box(0.24, 0.28, 0.24, stoneDark, tx + mx, 1.51, tz + mz));
            }
        }
        // Banner pole & crimson/gold pennant beside rear corner
        const bx = side * 1.38;
        const bz = -1.92;
        group.add(ctx.box(0.09, 2.25, 0.09, '#3a2c20', bx, 0.222, bz));
        group.add(ctx.box(0.15, 0.14, 0.15, '#d8b040', bx, 1.42, bz));
        group.add(ctx.box(0.46, 0.06, 0.06, '#5c4a32', bx, 1.24, bz));
        group.add(ctx.box(0.36, 0.76, 0.04, '#a8242c', bx, 0.84, bz + 0.05));
        group.add(ctx.box(0.22, 0.14, 0.05, '#d8b040', bx, 0.44, bz + 0.052));
    }
    // Low stepped parapet ledge connecting back turrets
    group.add(ctx.box(2.2, 0.48, 0.42, stoneDark, 0, -0.662, -2.02));
}

/**
 * Add carved stone dungeon pillar stumps and glowing brazier torches.
 * @param {any} group
 * @param {VoxelCtx} ctx
 * @param {StageRefs} stageRefs
 */
export function addDungeonDiorama(group, ctx, stageRefs) {
    const stone = '#444042';
    const stoneDark = '#2d292c';
    const pillars = [
        { x: -2.05, z: -1.75, h: 1.55, torch: true },
        { x: 2.05, z: -1.75, h: 1.55, torch: true },
        { x: -2.05, z: 1.45, h: 0.78, torch: true },
        { x: 2.05, z: 1.45, h: 0.62, torch: false },
    ];

    pillars.forEach((p, idx) => {
        group.add(ctx.box(0.84, 0.24, 0.84, stoneDark, p.x, -0.782, p.z));
        group.add(ctx.box(0.6, p.h, 0.6, stone, p.x, -0.664 + p.h * 0.5, p.z));
        const topY = -0.664 + p.h;
        group.add(ctx.box(0.74, 0.16, 0.74, stoneDark, p.x, topY + 0.078, p.z));
        if (p.torch) {
            group.add(ctx.box(0.5, 0.16, 0.5, '#242022', p.x, topY + 0.236, p.z));
            const flame = ctx.glowBox(0.24, 0.28, 0.24, '#ff9820', p.x, topY + 0.41, p.z, { intensity: 1.6 });
            const tip = ctx.glowBox(0.14, 0.16, 0.14, '#ffe066', p.x, topY + 0.58, p.z, { intensity: 1.8 });
            group.add(flame);
            group.add(tip);
            stageRefs?.animatedMeshes?.push({ mesh: tip, baseY: topY + 0.58, phase: idx * 1.7 });
        }
    });
}

/**
 * Add recessed translucent blue water tiles, shore rocks, stepping stones, and reeds.
 * @param {any} group
 * @param {VoxelCtx} ctx
 */
export function addLakeDiorama(group, ctx) {
    // Deep riverbed + raised mossy basin rim framing the right side without corner overlap
    group.add(ctx.box(1.48, 0.032, 4.02, '#10304a', 1.75, -0.888, 0));
    group.add(ctx.box(0.26, 0.092, 4.42, '#4c6e34', 0.86, -0.855, 0));
    group.add(ctx.box(0.18, 0.084, 4.42, '#5c7c42', 2.6, -0.86, 0));
    group.add(ctx.box(1.48, 0.08, 0.16, '#5c7c42', 1.74, -0.862, -2.12));
    group.add(ctx.box(1.48, 0.08, 0.16, '#5c7c42', 1.74, -0.862, 2.12));

    // Translucent-look water plane with optional 4-step toon gradient
    const grad = ctx.toonGradient?.();
    const waterMatOpts = {
        color: new ctx.THREE.Color('#1e74b4'),
        transparent: true,
        opacity: 0.78,
        ...(grad ? { gradientMap: grad } : {}),
    };
    const waterMesh = new ctx.THREE.Mesh(
        new ctx.THREE.BoxGeometry(1.46, 0.044, 4.0),
        new ctx.THREE.MeshToonMaterial(waterMatOpts),
    );
    waterMesh.position.set(1.75, -0.858, 0);
    waterMesh.receiveShadow = true;
    group.add(waterMesh);

    // Stepping stones across the water (staggered heights/Y)
    const stones = [
        [0.44, 0.11, 0.42, 1.3, -0.833, 1.05],
        [0.48, 0.12, 0.44, 1.72, -0.826, 0.15],
        [0.42, 0.1, 0.4, 1.48, -0.838, -0.82],
    ];
    ctx.boxes(group, '#747880', stones);

    // Shore boulders (staggered in X, Y, Z, and size to prevent coplanar Box3 planes)
    const rocks = [
        [0.58, 0.4, 0.54, 2.26, -0.695, -1.66],
        [0.42, 0.27, 0.38, 2.04, -0.758, -1.32],
        [0.5, 0.34, 0.48, 2.2, -0.728, 1.56],
    ];
    ctx.boxes(group, '#5a5e66', rocks);

    for (const [rx, rz, h] of [[1.03, -1.45, 0.72], [1.1, -1.22, 0.58], [1.07, 1.38, 0.66]]) {
        group.add(ctx.box(0.06, h, 0.06, '#4c8034', rx, -0.895 + h * 0.5, rz));
        group.add(ctx.box(0.09, 0.16, 0.09, '#6a4020', rx, -0.895 + h - 0.06, rz));
    }
}

/**
 * Add stepped basalt rock outcrops framing back and side corners.
 * @param {any} group
 * @param {VoxelCtx} ctx
 */
export function addCaveDiorama(group, ctx) {
    const rock = '#3c393e';
    const rockDark = '#2a282c';
    const rockLight = '#504d54';

    for (const side of [-1, 1]) {
        const cx = side * 2.1;
        group.add(ctx.box(1.1, 0.65, 1.1, rockDark, cx, -0.577, -1.75));
        group.add(ctx.box(0.84, 0.95, 0.84, rock, cx - side * 0.08, 0.223, -1.8));
        group.add(ctx.box(0.56, 0.75, 0.56, rockLight, cx + side * 0.04, 1.05, -1.85));
        group.add(ctx.box(0.28, 0.46, 0.28, rock, cx - side * 0.06, 1.62, -1.82));
        // Side mid-ground outcrops offset by 0.04 X so outer X never aligns with back outcrops
        group.add(ctx.box(0.76, 0.48, 0.76, rockDark, side * 2.24, -0.662, 1.05));
        group.add(ctx.box(0.48, 0.38, 0.48, rock, side * 2.28, -0.242, 1.1));
    }
}

/**
 * Add dark asphalt/sidewalk curb tiles, corner brick block, and amber streetlamp.
 * @param {any} group
 * @param {string} name
 * @param {VoxelCtx} ctx
 */
function _addCityDiorama(group, name, ctx) {
    // Raised concrete sidewalk curbs abutting cleanly at z = -1.29 without corner overlap
    group.add(ctx.box(5.3, 0.072, 1.05, '#525662', 0, -0.866, -1.82));
    group.add(ctx.box(1.05, 0.072, 3.49, '#525662', -2.125, -0.866, 0.455));

    // Corner brick/concrete block with warm glowing windows
    group.add(ctx.box(1.15, 2.05, 1.05, '#4c3430', -2.05, 0.145, -1.75));
    group.add(ctx.box(1.24, 0.16, 1.14, '#5a5e68', -2.05, 1.24, -1.75));
    group.add(ctx.glowBox(0.26, 0.32, 0.05, '#f0a828', -1.85, 0.55, -1.21, { intensity: 1.3 }));
    group.add(ctx.glowBox(0.26, 0.32, 0.05, '#f0a828', -2.25, -0.1, -1.21, { intensity: 1.3 }));

    if (name.includes('neon')) {
        group.add(ctx.glowBox(0.72, 0.14, 0.06, '#38e8ff', -2.05, 1.02, -1.2, { intensity: 1.5 }));
    }

    // Glowing amber streetlamp at back-right corner
    const lx = 2.08;
    const lz = -1.65;
    group.add(ctx.box(0.32, 0.22, 0.32, '#2a2e36', lx, -0.76, lz));
    group.add(ctx.box(0.12, 2.25, 0.12, '#20242c', lx, 0.38, lz));
    group.add(ctx.box(0.56, 0.1, 0.1, '#20242c', lx - 0.24, 1.46, lz));
    group.add(ctx.box(0.28, 0.08, 0.28, '#161a20', lx - 0.48, 1.41, lz));
    group.add(ctx.glowBox(0.2, 0.24, 0.2, '#ffaa28', lx - 0.48, 1.26, lz, { intensity: 1.6 }));
}

/**
 * Add chunky stepped 3D cloud clusters overhead.
 * @param {any} group
 * @param {boolean} darkSky
 * @param {VoxelCtx} ctx
 */
export function addCloudsDiorama(group, darkSky, ctx) {
    const light = darkSky ? '#2a2c3e' : '#e4e9f2';
    const shade = darkSky ? '#1a1c2a' : '#b8c2d6';
    const clusters = [
        [-2.1, 4.1, -1.2],
        [0.4, 4.4, -1.8],
        [2.2, 4.0, -1.0],
    ];
    for (const [cx, cy, cz] of clusters) {
        group.add(ctx.box(1.45, 0.42, 0.78, light, cx, cy, cz));
        group.add(ctx.box(0.95, 0.36, 0.64, shade, cx - 0.58, cy - 0.18, cz + 0.05));
        group.add(ctx.box(0.9, 0.38, 0.62, light, cx + 0.55, cy - 0.14, cz - 0.04));
        group.add(ctx.box(0.76, 0.28, 0.52, light, cx + 0.05, cy + 0.26, cz));
    }
}

/**
 * Add glowing crystal or ember spire corner accents for elemental/fantasy keywords.
 * @param {any} group
 * @param {string} spireCol
 * @param {string} baseRockCol
 * @param {VoxelCtx} ctx
 */
function _addCrystalCorners(group, spireCol, baseRockCol, ctx) {
    for (const side of [-1, 1]) {
        const cx = side * 2.08;
        const cz = -1.72;
        group.add(ctx.box(0.84, 0.34, 0.84, baseRockCol, cx, -0.732, cz));
        group.add(ctx.rotBox(ctx.glowBox(0.32, 0.88, 0.32, spireCol, cx, -0.18, cz, { intensity: 1.5 }), [0.08, 0.25, -side * 0.12]));
        group.add(ctx.rotBox(ctx.glowBox(0.2, 0.54, 0.2, spireCol, cx - side * 0.24, -0.37, cz + 0.22, { intensity: 1.3 }), [-0.14, -0.2, side * 0.18]));
    }
}

/**
 * Render themed corner accents for free-text scenes (fire, ice, magic, gold, etc.).
 * @param {any} group
 * @param {string} name
 * @param {VoxelCtx} ctx
 */
export function addThemedGenericDiorama(group, name, ctx) {
    if (/city|urban|downtown|street|neon/.test(name)) {
        _addCityDiorama(group, name, ctx);
    } else if (/fire|lava|volcano|hell|inferno/.test(name)) {
        _addCrystalCorners(group, '#ff5510', '#261414', ctx);
        group.add(ctx.glowBox(0.7, 0.04, 0.22, '#ff6818', -1.45, -0.878, 1.35, { intensity: 1.4 }));
    } else if (/ice|snow|frozen|tundra|arctic/.test(name)) {
        _addCrystalCorners(group, '#88e8ff', '#7498b4', ctx);
    } else if (/magic|arcane|myst|ruin/.test(name)) {
        _addCrystalCorners(group, '#b055ff', '#322648', ctx);
    } else if (/gold|throne|palace|royal/.test(name)) {
        _addCrystalCorners(group, '#ffd440', '#5a4418', ctx);
    } else if (!isSkyOnlyElement(name)) {
        for (const side of [-1, 1]) {
            group.add(ctx.box(0.7, 0.38, 0.7, '#4c4e58', side * 2.05, -0.712, -1.7));
            group.add(ctx.box(0.44, 0.34, 0.44, '#606470', side * 2.05, -0.354, -1.7));
        }
    }
}
