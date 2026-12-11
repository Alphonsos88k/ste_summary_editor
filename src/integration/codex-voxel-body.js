/**
 * @module codex-voxel-body
 * Base body meshes: head box with painted face, neck, tapered torso (shoulder
 * taper / hip flare / shoulder caps), arm and leg pivot groups, jowls and
 * suspender sleeves/collar.
 */

import { addBellyDome } from './codex-voxel-belly.js';
import { darken, hairColor, lighten } from './codex-voxel-color.js';
import { faceTexture } from './codex-voxel-face-texture.js';
import { box, noShadowBox, rotBox, smoothBevelBoxGeo, texBox, toonMat } from './codex-voxel-materials.js';
import { BODY_Y, THREE, rig } from './codex-voxel-runtime.js';
import { CLOTH_NOISE, shirtTexture, skinTexture } from './codex-voxel-textures.js';

export function addTierSleevesAndCollar(g, c, outfitStyle, bodyScale) {
    const style = (outfitStyle ?? '').toLowerCase();
    if (!style.includes('suspender')) return;
    const sleeveColor = lighten(c.shirt, 0.04);
    const aw = (bodyScale?.armW ?? 0.50) + 0.045;
    if (rig.limbs.armL) rig.limbs.armL.add(box(aw, 0.56, aw, sleeveColor, 0, -0.26, 0));
    if (rig.limbs.armR) rig.limbs.armR.add(box(aw, 0.56, aw, sleeveColor, 0, -0.26, 0));
    const bx = bodyScale?.bx ?? 1;
    const bz = bodyScale?.bz ?? 0.62;
    g.add(box(bx * 0.34, 0.12, bz + 0.01, lighten(c.shirt, 0.2), 0, BODY_Y.COLLAR, 0));
}

// Head — 1/5 hair band painted around all faces, hair-colour top face,
// painted pixel face on the front (+z). Voxel hair attaches onto this base.
function _addHead(g, c, template, bodyScale, expression) {
    const hairStyle = (c.hair_style ?? 'short').toLowerCase();
    const bald      = hairStyle === 'bald' || hairStyle === 'mohawk' || Boolean(c.bandit_mask);
    const hairCol = hairColor(c);
    const bands   = bald ? null : [{ from: 0, to: 0.2, color: hairCol }];
    const sideTex = skinTexture(c.skin, bands, 'head');
    const topTex  = bald ? sideTex : skinTexture(hairCol, null, 'headtop');
    const side    = () => toonMat({ map: sideTex });
    // Eyes/teeth glow faintly (emissive mask) so the spec eye colour reads
    // true under tinted stage lights instead of shifting toward magenta
    const face    = faceTexture(c, template, expression);
    const front   = toonMat({ map: face.map, emissiveMap: face.glow, emissive: 0xffffff, emissiveIntensity: 0.42 });
    // BoxGeometry material order: +x, -x, +y (top), -y, +z (front), -z
    const mesh = new THREE.Mesh(
        smoothBevelBoxGeo(bodyScale.headW, bodyScale.headH, 1, 0.93),
        [side(), side(), toonMat({ map: topTex }), side(), front, side()],
    );
    mesh.castShadow    = true;
    mesh.receiveShadow = true;
    mesh.position.set(0, BODY_Y.HEAD, 0);
    g.add(mesh);
}

function _addTorsoTaperSides(g, shirtBodyTex, bz, shoulderW, waistW) {
    const diff = (shoulderW - waistW) * 0.5;
    if (diff <= 0.01) return;
    const innerAnchor = waistW * 0.28;
    const outW = waistW * 0.5 + diff * 0.48;
    const spanW = Math.max(0.08, outW - innerAnchor);
    const cx = innerAnchor + spanW * 0.5;
    const tilt = Math.min(0.28, diff / 0.96);
    for (const side of [-1, 1]) {
        const wedge = texBox(spanW, 0.96, bz * 0.95, shirtBodyTex, side * cx, 1.48, 0);
        g.add(rotBox(wedge, [0, 0, -side * tilt]));
    }
}

function _addLowerHipFlare(g, shirtBodyTex, bz, shoulderW, waistW) {
    const diff = (waistW - shoulderW) * 0.5;
    if (diff <= 0.01) return;
    const innerAnchor = shoulderW * 0.28;
    const hipSpan = Math.max(0.08, waistW * 0.5 - innerAnchor);
    const hipCx = innerAnchor + hipSpan * 0.5;
    const midSpan = Math.max(0.08, shoulderW * 0.5 + diff * 0.5 - innerAnchor);
    const midCx = innerAnchor + midSpan * 0.5;
    const tilt = Math.min(0.24, diff / 0.48);
    for (const side of [-1, 1]) {
        g.add(texBox(hipSpan, 0.44, bz * 0.95, shirtBodyTex, side * hipCx, 1.02, 0));
        const slope = texBox(midSpan, 0.48, bz * 0.93, shirtBodyTex, side * midCx, 1.44, 0);
        g.add(rotBox(slope, [0, 0, side * tilt]));
    }
}

function _addShoulderCaps(g, c, bz, shoulderW) {
    const capCol = lighten(c.shirt, 0.04);
    for (const side of [-1, 1]) {
        const cap = noShadowBox(0.20, 0.22, bz * 0.86, capCol, side * (shoulderW * 0.5 - 0.07), 1.88, 0);
        g.add(rotBox(cap, [0, 0, -side * 0.14]));
    }
}

// Muscular: two pec blocks pushing the shirt forward (broad chest over a
// narrow waist = V taper); the gap between them shades as a centre line
function _addChestRelief(g, shirtBodyTex, bz, shoulderW) {
    const pecW = shoulderW * 0.37;
    for (const side of [-1, 1]) {
        g.add(texBox(pecW, 0.36, 0.1, { map: shirtBodyTex, ao: 0.86 }, side * (pecW * 0.5 + 0.015), 1.70, bz * 0.5 + 0.03));
    }
}

// Arms swing out just enough to clear wide hips (the belly dome itself wraps
// around in front of the arms, so it never forces a splay)
function _armSplay(bodyScale, armX, armW) {
    const hipHalf = bodyScale.bx * (bodyScale.waistScale ?? 1) * 0.5;
    const innerEdge = armX - armW * 0.5;
    const need = Math.max(0, (hipHalf + 0.035 - innerEdge) / 0.98);
    return Math.min(0.3, Math.asin(Math.min(1, need)));
}

function _addTorso(g, c, bodyScale, opts) {
    const { tier, outfitSty } = opts;
    const { bx, bz, shoulderScale = 1, waistScale, bellyDepth, buildKey } = bodyScale;
    const shirtTex = shirtTexture(c, tier, true);
    const shirtBodyTex = shirtTexture(c, tier, false);
    const shoulderW = bx * shoulderScale;
    const waistW = bx * waistScale;

    // Single continuous main torso from y = 0.80..2.00 — ZERO horizontal chest seams or stripes
    if (shoulderW > waistW + 0.02) {
        g.add(texBox(waistW, 1.20, bz, shirtTex, 0, BODY_Y.CHEST, 0));
        _addTorsoTaperSides(g, shirtBodyTex, bz, shoulderW, waistW);
    } else if (waistW > shoulderW + 0.02) {
        g.add(texBox(shoulderW, 1.20, bz, shirtTex, 0, BODY_Y.CHEST, 0));
        _addLowerHipFlare(g, shirtBodyTex, bz, shoulderW, waistW);
    } else {
        g.add(texBox(shoulderW, 1.20, bz, shirtTex, 0, BODY_Y.CHEST, 0));
    }

    if ((buildKey === 'muscular' || shoulderScale >= 1.12) && !/armor|knight/.test(outfitSty)) {
        _addShoulderCaps(g, c, bz, shoulderW);
    }
    if (buildKey === 'muscular' && !bodyScale.hasShell && !/armor|knight/.test(outfitSty)) {
        _addChestRelief(g, shirtBodyTex, bz, shoulderW);
    }
    if (bellyDepth > 0 && !/armor|knight/.test(outfitSty)) {
        addBellyDome(g, c, bodyScale, shirtBodyTex, outfitSty);
    }
}

// Shared base body — distinct anatomical proportions per build, limbs in pivot groups for idle animation.
export function addBaseBody(g, c, bodyScale, opts) {
    const { template, tier, expression, outfitSty } = opts;
    const { bx, bz, shoulderScale = 1, armW, legW, headW, buildKey } = bodyScale;
    rig.bodyScale = bodyScale;

    const headGroup = new THREE.Group();
    _addHead(headGroup, c, template, bodyScale, expression);
    if (buildKey === 'fat' || buildKey === 'stocky') {
        const jowlTex = skinTexture(c.skin, null, 'jowl');
        headGroup.add(texBox(headW + 0.10, 0.26, 0.68, jowlTex, 0, BODY_Y.HEAD - 0.25, 0.04));
    }
    g.add(headGroup);
    rig.limbs.headGroup = headGroup;

    // 3D neck column bridging torso (y=2.00) to head (y=2.16) cleanly without chin stripe
    const neckTex = skinTexture(darken(c.skin, 0.04), null, 'neck');
    const neckMesh = texBox(0.42 * headW, 0.22, 0.42, neckTex, 0, 2.09, 0);
    neckMesh.castShadow = false;
    g.add(neckMesh);

    _addTorso(g, c, bodyScale, { tier, outfitSty });

    // Arms positioned directly off actual shoulder width: (bx * shoulderScale) * 0.5 + armW * 0.5 + 0.02
    const armTex    = skinTexture(c.skin, null, 'arm');
    const shoulderY = BODY_Y.CHEST + 0.6;   // 2.0
    const armX      = (bx * shoulderScale) * 0.5 + armW * 0.5 + 0.02;
    const handTex   = skinTexture(lighten(c.skin, 0.08), null, 'hand');
    const handW     = armW * 0.92;
    rig.armSplay    = _armSplay(bodyScale, armX, armW);

    const armL = new THREE.Group();
    armL.position.set(-armX, shoulderY, 0);
    armL.add(texBox(armW, 0.92, armW, armTex, 0, -0.46, 0));
    const handL = texBox(handW, 0.31, handW, handTex, -0.06, -1.05, 0.03);
    handL.rotation.set(0.05, 0.07, 0.05);
    armL.add(handL);
    g.add(armL);
    rig.limbs.armL = armL;

    const armR = new THREE.Group();
    armR.position.set(armX, shoulderY, 0);
    armR.add(texBox(armW, 0.92, armW, armTex, 0, -0.46, 0));
    const handR = texBox(handW, 0.31, handW, handTex, 0.06, -1.05, 0.03);
    handR.rotation.set(0.05, -0.07, -0.05);
    armR.add(handR);
    g.add(armR);
    rig.limbs.armR = armR;

    // Legs — soft cloth shading + painted cuff; flat shoes (widened legX clears heavy builds/sneakers)
    const legTex  = skinTexture(c.pants, [{ from: 0.9, to: 1, color: darken(c.pants, 0.1) }], 'leg', CLOTH_NOISE);
    const shoeTex = skinTexture(c.shoes, null, 'shoe');
    const hipTopY = BODY_Y.HIP + 0.6;    // 0.8
    const legX    = Math.max(0.24, Math.max(legW * 0.5 + 0.05, 0.275 * bx));
    const shoeW   = Math.max(legW + 0.05, 0.48 * bx);

    const legL = new THREE.Group();
    legL.position.set(-legX, hipTopY, 0);
    legL.add(texBox(legW, 1.2, 0.8 * bz, legTex,  0, -0.6,  0    ));
    legL.add(texBox(shoeW, 0.28, 0.7,     shoeTex, 0, -1.26, 0.05 ));
    g.add(legL);
    rig.limbs.legL = legL;

    const legR = new THREE.Group();
    legR.position.set(legX, hipTopY, 0);
    legR.add(texBox(legW, 1.2, 0.8 * bz, legTex,  0, -0.6,  0    ));
    legR.add(texBox(shoeW, 0.28, 0.7,     shoeTex, 0, -1.26, 0.05 ));
    g.add(legR);
    rig.limbs.legR = legR;
}
