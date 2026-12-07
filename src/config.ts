import type { ColorId } from './core/types';

/** Base logical resolution (GDD §2, §13.1). Scaled with Phaser Scale Manager FIT. */
export const GAME_W = 720;
export const GAME_H = 1280;

export const FONT = '"Exo 2", sans-serif';

/** Palette (GDD §12, UI kit §13.2). */
export const PAL = {
  bg: 0x0b1026,
  panel: 0x141a3a,
  cell: 0x1b2350,
  accent: 0x7c3aed,
  accentLight: 0xc4b5fd,
  violet: 0x8b5cf6,
  cyan: 0x22d3ee,
  magenta: 0xe879f9,
  yellow: 0xfacc15,
  orange: 0xfb923c,
  lime: 0xa3e635,
  rose: 0xf43f5e,
  slate: 0x334155,
  dim: 0x020617,
  white: 0xffffff,
  ghostOk: 0x4ade80,
  ghostBad: 0xf43f5e,
} as const;

/** CSS colour strings for text. */
export const TXT = {
  main: '#e2e8f0',
  muted: '#94a3b8',
  faint: '#64748b',
  lavender: '#c4b5fd',
  cyan: '#22d3ee',
  magenta: '#e879f9',
  yellow: '#facc15',
  lime: '#a3e635',
  rose: '#fda4af',
  white: '#ffffff',
} as const;

export const BLOCK_COLORS: Record<ColorId, number> = {
  cyan: PAL.cyan,
  yellow: PAL.yellow,
  orange: PAL.orange,
  magenta: PAL.magenta,
  violet: PAL.violet,
  lime: PAL.lime,
};

/** Logo pattern from the GDD mockups: [col, row, colourIndex]. */
export const LOGO_CELLS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 2, 0],
  [1, 2, 0],
  [2, 2, 0],
  [2, 1, 0],
  [4, 0, 1],
  [4, 1, 1],
  [5, 1, 1],
  [5, 2, 1],
  [7, 1, 2],
  [7, 2, 2],
  [8, 1, 2],
  [8, 2, 2],
  [10, 0, 3],
  [10, 1, 3],
  [10, 2, 3],
  [11, 2, 3],
];
export const LOGO_COLORS: ReadonlyArray<ColorId> = ['cyan', 'magenta', 'lime', 'orange'];

/**
 * Screen layout of S-12 (GDD mockup is 360x640, i.e. half of 720x1280: coordinates ×2).
 * Cell 76 px, board 608×608 (GDD §13.1).
 */
export const LAYOUT = {
  hud: { x: 20, y: 24, w: 680, h: 128 },
  pause: { x: 648, y: 88 },
  /** Reserved row for the energy meter (not in the MVP) + streak label on the right. */
  energyRow: { y: 184 },
  board: { x: 56, y: 224, cell: 76, size: 8 },
  /** Reserved for the power-up panel (not in the MVP). */
  powerUps: { x: 20, y: 856, w: 680, h: 92 },
  tray: { x: 20, y: 976, w: 680, h: 264, cell: 40 },
} as const;

export const CLEAR_ANIM_MS = 350;
export const TRAY_APPEAR_MS = 150;
export const TOUCH_OFFSET_CELLS = 1.5;
/** A dragged piece moves this many times farther than the pointer (15 % faster), see D-63. */
export const DRAG_SPEED = 1.15;
export const GAME_OVER_DELAY_MS = 600;
export const MAX_PARTICLES = 300;

export const SCENES = {
  boot: 'Boot',
  preload: 'Preload',
  menu: 'Menu',
  game: 'Game',
  pause: 'Pause',
  gameOver: 'GameOver',
  records: 'Records',
} as const;
