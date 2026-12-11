/**
 * @module codex-voxel-anthro
 * Anthro species head features: 3D lion mane + chest ruff, species muzzles
 * (lion / raccoon / generic) and the dispatcher that adds muzzle, mane and top
 * ears.
 */

import { addTopAnthroEars } from './codex-voxel-appendages.js';
import { darken, lighten, mixColor } from './codex-voxel-color.js';
import { box, noShadowBox, rotBox } from './codex-voxel-materials.js';

function _addLionMane(headGroup, bodyGroup, c, bodyScale) {
    const hairStyle = (c.hair_style ?? '').toLowerCase();
    const maneCol = c.hair && c.hair !== '#6b4423' ? c.hair : '#6e2e10';
    const maneDark = darken(maneCol, 0.14);
    const maneLight = lighten(maneCol, 0.10);
    const headW = bodyScale?.headW ?? 1;
    const bx = bodyScale?.bx ?? 1;
    const bz = bodyScale?.bz ?? 0.62;

    if (hairStyle !== 'hooded') {
        // Crown & forehead crest
        headGroup.add(box(1.26 * headW, 0.28, 1.02, maneCol, 0, 3.24, -0.08));
        headGroup.add(box(1.06 * headW, 0.20, 0.88, maneLight, 0, 3.39, -0.10));
        for (const tx of [-0.28, 0, 0.28]) {
            headGroup.add(rotBox(box(0.24, 0.16, 0.20, maneLight, tx * headW, 3.14, 0.42), [0.18, 0, -tx * 0.2]));
        }
        // Thick left & right side ruff + flared tufts
        for (const side of [-1, 1]) {
            headGroup.add(box(0.28, 1.06, 0.94, maneCol, side * (0.50 * headW + 0.12), 2.68, -0.06));
            headGroup.add(rotBox(box(0.18, 0.42, 0.48, maneLight, side * (0.50 * headW + 0.22), 2.94, -0.04), [0, 0, -side * 0.16]));
            headGroup.add(rotBox(box(0.18, 0.44, 0.48, maneDark,  side * (0.50 * headW + 0.22), 2.48, -0.08), [0, 0, -side * 0.18]));
        }
        // Back mane cascade
        headGroup.add(box(1.28 * headW, 1.18, 0.26, maneDark, 0, 2.64, -0.56));
        headGroup.add(box(1.06 * headW, 0.94, 0.22, maneCol,  0, 2.52, -0.68));
    }

    // Chin ruff & upper chest mane collar (clears 3D snout)
    headGroup.add(box(0.86 * headW, 0.24, 0.44, maneCol,   0, 2.14, 0.24));
    headGroup.add(box(0.58 * headW, 0.22, 0.26, maneLight, 0, 2.02, 0.36));
    if (bodyGroup) {
        const zChest = bz * 0.5 + (bodyScale?.hasShell ? 0.13 : 0.08);
        bodyGroup.add(box(Math.min(1.18, bx * 0.92), 0.34, 0.24, maneDark, 0, 1.92, zChest));
        bodyGroup.add(box(0.54, 0.26, 0.18, maneCol, 0, 1.74, zChest + 0.04));
    }
}

function _addSpeciesMuzzle(g, c, tier, species) {
    const zones = c.zones ?? {};
    const muzzleColor = zones.face_mask ?? darken(c.skin, 0.07);
    const bridgeColor = mixColor(muzzleColor, c.skin, 0.35);

    if (species === 'lion') {
        // Broad feline snout + dark inverted triangle nose
        g.add(box(0.54, 0.24, 0.26, muzzleColor, 0, 2.38, 0.55));
        g.add(box(0.28, 0.14, 0.20, bridgeColor, 0, 2.52, 0.54));
        g.add(noShadowBox(0.22, 0.07, 0.09, '#1a1210', 0, 2.49, 0.70));
        g.add(noShadowBox(0.12, 0.07, 0.09, '#1a1210', 0, 2.43, 0.705));
        g.add(noShadowBox(0.035, 0.08, 0.04, '#2b1c17', 0, 2.36, 0.69));
        return;
    }
    if (species === 'raccoon') {
        // Compact pale muzzle + pointed dark nose tip
        const racMuzzle = zones.face_mask ?? '#dfe3ea';
        g.add(box(0.38, 0.20, 0.24, racMuzzle, 0, 2.38, 0.54));
        g.add(box(0.22, 0.11, 0.22, '#eef2f6', 0, 2.49, 0.56));
        g.add(noShadowBox(0.13, 0.09, 0.10, '#1a1a22', 0, 2.47, 0.69));
        return;
    }

    // Standard 2-tier 3D muzzle (main snout + upper nose bridge + nose pad + flared nostrils)
    g.add(box(0.48, 0.26, 0.30, muzzleColor, 0, 2.38, 0.56));
    g.add(box(0.30, 0.13, 0.22, bridgeColor, 0, 2.52, 0.56));
    g.add(noShadowBox(0.18, 0.11, 0.10, '#1a1210', 0, 2.47, 0.72));
    g.add(noShadowBox(0.07, 0.07, 0.06, '#2b1c17', -0.095, 2.45, 0.71));
    g.add(noShadowBox(0.07, 0.07, 0.06, '#2b1c17',  0.095, 2.45, 0.71));
    if (tier !== 'minimum') {
        g.add(noShadowBox(0.06, 0.03, 0.02, '#4a3c38', -0.03, 2.50, 0.765));
    }
}

export function addAnthroFeatures(g, c, opts = {}) {
    const { bodyGroup = null, bodyScale = null, tier = 'high', species = '', hasMuzzle = true, hasMane = false, earStyle = 'anthro' } = opts;
    if (hasMuzzle) {
        _addSpeciesMuzzle(g, c, tier, species);
    }
    if (hasMane) {
        _addLionMane(g, bodyGroup, c, bodyScale);
    }
    if (['lion', 'raccoon', 'cat', 'anthro'].includes(earStyle)) {
        addTopAnthroEars(g, c, earStyle);
    }
}
