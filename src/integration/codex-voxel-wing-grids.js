/**
 * @module codex-voxel-wing-grids
 * Pixel-art grids for the voxel wings (valkyrie plume, angel primary/covert
 * feathers, demon and bat membranes, fairy wing). Letters map to palette
 * keys chosen by the wing builders in codex-voxel-wings.js.
 */

// ─── Pixel-art grids ────────────────────────────────────────────────────────

export const VALKYRIE_PLUME_GRID = [
    '......HHH',
    '....HHHHB',
    '...HHHBBB',
    '..HHBBBSS',
    '.HHBBBSS.',
    'HHBBBSS..',
    'HHBBBS...',
    'HBBBS....',
    'BBBS.....',
    'BBS......',
];

export const ANGEL_PRIMARY_GRID = [
    '......HHHHH.....',
    '....HHHHHHHHB...',
    '....HHHBBBBBBBBS',
    '..HHHHBBBBBBBBBS',
    'HHHHHBBBBBBBBBSS',
    'HHHBBBBBBBBBBS..',
    '.HHBBBBBBBBBBSS.',
    '.HHBBBBBBBBBS...',
    '..HBBBBBBBBBSS..',
    '..HBBBBBBBBS....',
    '...BBBBBBBBSS...',
    '...BBBBBBBS.....',
    '....BBBBBBSS....',
    '....BBBBBS......',
    '.....BBBSS......',
    '......SSS.......',
];

export const ANGEL_COVERT_GRID = [
    '....HHHHH...',
    '..HHHHHHHHB.',
    '.HHHHBBBBBBB',
    'HHHHBBBBBBBS',
    'HHBBBBBBBBSS',
    '.HBBBBBBSS..',
    '..BBBBSSS...',
    '...SSSS.....',
];

export const DEMON_MEMBRANE_GRID = [
    '.....BB........',
    '....BBBBBB.....',
    '....BRMMMMBBBB.',
    '..BBRRMMMMMMMBB',
    'BBRRMMMMMMMMMMR',
    'BRMMMMMRMMMMMR.',
    'RMMMMMRMMMMMD..',
    '.MMMMDRMMMMD...',
    '.MMMDD.RMMMD...',
    '.MMDD..RMMDD...',
    '..MD....RMD....',
    '..D......D.....',
];

// Bat: scalloped trailing edge between long finger bones
export const BAT_MEMBRANE_GRID = [
    '.....BB........',
    '....BBBBBB.....',
    '...BRMMMMBBBBB.',
    '..BRMMMRMMMMMBB',
    '.BRMMMMRMMMMRMB',
    'BRMMMMMRMMMRMMR',
    'RMMMMMRMMMRMMD.',
    'MMMMMRMMMRMMD..',
    'MMDMMRDMMRDMD..',
    'MD.DMR.DMR.D...',
    'D...DR..DR.....',
];

export const FAIRY_WING_GRID = [
    '......OOOOO...',
    '....OOWWWWWOO.',
    '...OOWVVWWWEWO',
    '..OOWWVWWWWBWO',
    '.OOWWWVVVWWBBO',
    'OOWWWWVWWVVBB.',
    'OVVVWWVWWWWBO.',
    'OOWWVVWWWWOO..',
    '.OOWWVVWOO....',
    '.OOWWVWWBBO...',
    '..OOWVWWBBO...',
    '..OOWWWBEO....',
    '...OOBBBO.....',
    '....OOOO......',
];
