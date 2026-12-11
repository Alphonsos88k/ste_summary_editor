/**
 * @module codex-voxel-pixel-plane
 * Pixel-plane extruder shared by wings and props: turns a character grid +
 * palette into thin voxel boxes (with emissive pixels), plus the shared JSDoc
 * types and size scales.
 */

/**
 * @typedef {Object} VoxelCtx
 * @property {any} THREE
 * @property {(w: number, h: number, d: number, color: string, x: number, y: number, z: number) => any} box
 * @property {(mesh: any, rot?: number[]) => any} rotBox
 * @property {(group: any, color: string, specs: number[][]) => void} boxes
 * @property {(w: number, h: number, d: number, color: string, x: number, y: number, z: number, opts?: { emissiveIntensity?: number }) => any} glowBox
 * @property {(hex: string, amt: number) => string} lighten
 * @property {(hex: string, amt: number) => string} darken
 * @property {(a: string, b: string, t: number) => string} mixColor
 * @property {(str: string) => () => number} seededRnd
 * @property {Record<string, number>} Y
 * @property {number} [headW]
 * @property {number} [headH]
 * @property {number} [armW]
 * @property {{ headW?: number, headH?: number, armW?: number, [key: string]: any }} [bodyScale]
 * @property {{ cape?: boolean, hooded?: boolean, longHair?: boolean, hat?: boolean }} [wingFit]
 */

/**
 * @typedef {Object} PixelPlaneOpts
 * @property {number} [pixelSize]
 * @property {number} [thickness]
 * @property {'center'|'left'|'right'|'bottom'} [anchor]
 * @property {boolean} [mirrorX]
 * @property {string} [emissiveChars]
 */

/**
 * @typedef {Object} VoxelAcc
 * @property {string} [type]
 * @property {string} [style]
 * @property {string} [color]
 * @property {string} [size]
 * @property {string} [position]
 */

/**
 * @typedef {Object} VoxelColors
 * @property {string} [accent]
 * @property {string} [hair]
 * @property {string} [shirt]
 */

/**
 * @typedef {Object} VoxelLimbs
 * @property {any} [armL]
 * @property {any} [armR]
 */

const _DEFAULT_PIXEL_SIZE = 0.085;
const _DEFAULT_THICKNESS = 0.08;
export const SIZE_SCALES = { small: 0.75, medium: 1.0, large: 1.25 };

// ─── Pixel-plane voxel extruder ─────────────────────────────────────────────

/**
 * Resolve the horizontal center X of a merged pixel run.
 * @param {{ startCol: number, runLen: number, cols: number, anchor: string, pixelSize: number }} span
 * @returns {number}
 */
function _resolveRunCenterX(span) {
    const mid = span.startCol + span.runLen * 0.5;
    if (span.anchor === 'left') return mid * span.pixelSize;
    if (span.anchor === 'right') return (mid - span.cols) * span.pixelSize;
    return (mid - span.cols * 0.5) * span.pixelSize;
}

/**
 * Create a single merged voxel strip mesh (glow or standard toon box).
 * @param {{ w: number, h: number, d: number, color: string, x: number, y: number, emissive: boolean }} spec
 * @param {VoxelCtx} ctx
 * @returns {any}
 */
function _createPixelBox(spec, ctx) {
    if (spec.emissive && typeof ctx.glowBox === 'function') {
        return ctx.glowBox(spec.w, spec.h, spec.d, spec.color, spec.x, spec.y, 0, { emissiveIntensity: 0.8 });
    }
    return ctx.box(spec.w, spec.h, spec.d, spec.color, spec.x, spec.y, 0);
}

/**
 * Run-length merge one normalized grid row into horizontal box meshes.
 * @param {any} group
 * @param {string} rowStr
 * @param {{ y: number, cols: number, pixelSize: number, thickness: number, anchor: string, palette: Record<string, string>, emissiveChars: string }} rowState
 * @param {VoxelCtx} ctx
 */
function _appendPixelRow(group, rowStr, rowState, ctx) {
    const { y, cols, pixelSize, thickness, anchor, palette, emissiveChars } = rowState;
    let col = 0;
    while (col < cols) {
        const ch = rowStr[col];
        const color = palette?.[ch];
        if (ch === '.' || ch === ' ' || !color) {
            col += 1;
            continue;
        }
        let end = col + 1;
        while (end < cols && rowStr[end] === ch) {
            end += 1;
        }
        const runLen = end - col;
        const x = _resolveRunCenterX({ startCol: col, runLen, cols, anchor, pixelSize });
        const mesh = _createPixelBox({
            w: runLen * pixelSize,
            h: pixelSize,
            d: thickness,
            color,
            x,
            y,
            emissive: emissiveChars.includes(ch),
        }, ctx);
        group.add(mesh);
        col = end;
    }
}

/**
 * Extrude an ASCII pixel-art grid into a low-mesh-count `THREE.Group`.
 * Horizontally merges contiguous identical characters per row into single boxes.
 *
 * @param {string[]} grid - Rows top-to-bottom; `.` and space are transparent.
 * @param {Record<string, string>} palette - Map from character to CSS/hex color.
 * @param {PixelPlaneOpts|null|undefined} opts
 * @param {VoxelCtx} ctx
 * @returns {any} THREE.Group containing the extruded voxel strips.
 */
export function buildPixelPlane(grid, palette, opts, ctx) {
    const group = new ctx.THREE.Group();
    if (!Array.isArray(grid) || grid.length === 0) return group;

    const cfg = opts || {};
    const pixelSize = cfg.pixelSize ?? _DEFAULT_PIXEL_SIZE;
    const thickness = cfg.thickness ?? _DEFAULT_THICKNESS;
    const anchor = cfg.anchor ?? 'center';
    const mirrorX = Boolean(cfg.mirrorX);
    const emissiveChars = typeof cfg.emissiveChars === 'string' ? cfg.emissiveChars : '';

    let cols = 0;
    for (const row of grid) {
        if (typeof row === 'string' && row.length > cols) cols = row.length;
    }
    if (cols === 0) return group;

    const rows = grid.length;
    for (let r = 0; r < rows; r += 1) {
        const raw = typeof grid[r] === 'string' ? grid[r] : '';
        const padded = raw.padEnd(cols, '.');
        const rowStr = mirrorX ? padded.split('').reverse().join('') : padded;
        const y = anchor === 'bottom'
            ? (rows - 0.5 - r) * pixelSize
            : (rows * 0.5 - 0.5 - r) * pixelSize;

        _appendPixelRow(group, rowStr, {
            y,
            cols,
            pixelSize,
            thickness,
            anchor,
            palette: palette || {},
            emissiveChars,
        }, ctx);
    }

    return group;
}
