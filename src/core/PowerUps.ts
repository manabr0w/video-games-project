// Power-up rules (GDD §9) and their interaction with special cells (GDD §8, table
// «Взаємодія з бонусами»). Pure functions on Board; GameSession owns inventory and turn rules.
import { Board, BOARD_SIZE } from './Board';
import { FAMILIES } from './Shapes';
import type { Cell, MoveResult, PowerUpType, Shape } from './types';

/** Maximum number of each power-up in the inventory (GDD §9). */
export const INVENTORY_CAP = 3;

/** Stardust (✦) granted instead of a power-up that would exceed INVENTORY_CAP (GDD §11). */
export const OVERFLOW_STARDUST = 10;

/** Prices in Stardust (GDD §9, §11). */
export const POWER_UP_PRICES: Readonly<Record<PowerUpType, number>> = {
  bomb: 60,
  laser: 50,
  reroll: 30,
  rotate: 30,
};

export const POWER_UP_TYPES: ReadonlyArray<PowerUpType> = ['bomb', 'laser', 'reroll', 'rotate'];

/** Bomb: +2 per destroyed filled cell. */
export const BOMB_POINTS_PER_CELL = 2;
/** Laser: +10 per cleared line (no multiplier). */
export const LASER_POINTS_PER_LINE = 10;
/** Collected crystal: +20 (no multiplier), by any source. */
export const CRYSTAL_POINTS = 20;
/** Charge of a black hole when the level data does not set one (GDD §8). */
export const HOLE_CHARGE = 3;

export type Destroyed = MoveResult['destroyed'];

export const noDestroyed = (): Destroyed => ({
  blocks: 0,
  asteroids: 0,
  crystals: 0,
  iceBroken: 0,
  holesClosed: 0,
});

/** What happened to one cell, for VFX: `before` is the cell before the power-up. */
export interface AffectedCell {
  row: number;
  col: number;
  before: Cell;
  after: Cell;
}

/** Board-side result of a bomb or laser. */
export interface BoardEffect {
  points: number;
  destroyed: Destroyed;
  cells: AffectedCell[];
}

const EMPTY: Cell = { kind: 'empty' };

/** A cell a bomb or laser can change: anything except an empty cell. */
const isTarget = (cell: Cell): boolean => cell.kind !== 'empty';

/** Cells of the 3x3 zone around (row, col), clipped at the board edges. */
export function bombZone(row: number, col: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let r = row - 1; r <= row + 1; r++)
    for (let c = col - 1; c <= col + 1; c++) if (Board.inBounds(r, c)) out.push([r, c]);
  return out;
}

/** Cells of one row or column. */
export function lineCells(line: 'row' | 'col', index: number): Array<[number, number]> {
  return Array.from({ length: BOARD_SIZE }, (_, i) =>
    line === 'row' ? ([index, i] as [number, number]) : ([i, index] as [number, number]),
  );
}

/** A bomb is valid on any cell of the board whose 3x3 zone contains something to destroy. */
export function canBomb(board: Board, row: number, col: number): boolean {
  if (!Board.inBounds(row, col)) return false;
  return bombZone(row, col).some(([r, c]) => isTarget(board.getCell(r, c)));
}

/** A laser is valid on an existing row/column that contains something to clear. */
export function canLaser(board: Board, line: 'row' | 'col', index: number): boolean {
  if (line !== 'row' && line !== 'col') return false;
  if (!Number.isInteger(index) || index < 0 || index >= BOARD_SIZE) return false;
  return lineCells(line, index).some(([r, c]) => isTarget(board.getCell(r, c)));
}

/** Rotate is not available for shapes with a single orientation (1x1, 2x2, 3x3). */
export function canRotate(shape: Shape | null | undefined): boolean {
  if (!shape) return false;
  const fam = FAMILIES.find((f) => f.family === shape.family);
  return fam !== undefined && fam.variants > 1;
}

/**
 * Bomb (GDD §8, §9): everything in the clipped 3x3 zone is destroyed. Block / asteroid / ice
 * give +2 each; ice is destroyed fully (+1 ice goal); a crystal is collected (+20, not +2);
 * a black hole is closed at once. Returns null (board untouched) when the target is invalid.
 */
export function applyBomb(board: Board, row: number, col: number): BoardEffect | null {
  if (!canBomb(board, row, col)) return null;
  const effect: BoardEffect = { points: 0, destroyed: noDestroyed(), cells: [] };
  for (const [r, c] of bombZone(row, col)) {
    const before = board.getCell(r, c);
    if (!isTarget(before)) continue;
    switch (before.kind) {
      case 'block':
        effect.destroyed.blocks++;
        effect.points += BOMB_POINTS_PER_CELL;
        break;
      case 'asteroid':
        effect.destroyed.asteroids++;
        effect.points += BOMB_POINTS_PER_CELL;
        break;
      case 'ice':
        effect.destroyed.iceBroken++;
        effect.points += BOMB_POINTS_PER_CELL;
        break;
      case 'crystal':
        effect.destroyed.crystals++;
        effect.points += CRYSTAL_POINTS;
        break;
      case 'hole':
        effect.destroyed.holesClosed++;
        break;
    }
    board.setCell(r, c, EMPTY);
    effect.cells.push({ row: r, col: c, before: { ...before }, after: { ...EMPTY } });
  }
  return effect;
}

/**
 * Laser (GDD §8, §9): clears one row or column like a line clear. +10 for the line; blocks and
 * asteroids are destroyed; ice loses its layer and stays as a normal block (+1 ice goal);
 * crystals are collected (+20); a hole on the line loses 1 charge and closes at 0.
 * Returns null (board untouched) when the target is invalid.
 */
export function applyLaser(board: Board, line: 'row' | 'col', index: number): BoardEffect | null {
  if (!canLaser(board, line, index)) return null;
  const effect: BoardEffect = {
    points: LASER_POINTS_PER_LINE,
    destroyed: noDestroyed(),
    cells: [],
  };
  for (const [r, c] of lineCells(line, index)) {
    const before = board.getCell(r, c);
    if (!isTarget(before)) continue;
    let after: Cell = EMPTY;
    switch (before.kind) {
      case 'block':
        effect.destroyed.blocks++;
        break;
      case 'asteroid':
        effect.destroyed.asteroids++;
        break;
      case 'ice':
        effect.destroyed.iceBroken++;
        after = { kind: 'block', ...(before.color ? { color: before.color } : {}) };
        break;
      case 'crystal':
        effect.destroyed.crystals++;
        effect.points += CRYSTAL_POINTS;
        break;
      case 'hole': {
        const charge = (before.holeCharge ?? HOLE_CHARGE) - 1;
        if (charge <= 0) effect.destroyed.holesClosed++;
        else after = { kind: 'hole', holeCharge: charge };
        break;
      }
    }
    board.setCell(r, c, after);
    effect.cells.push({ row: r, col: c, before: { ...before }, after: { ...after } });
  }
  return effect;
}
