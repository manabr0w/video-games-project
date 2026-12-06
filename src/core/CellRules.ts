// What a line clear does to one cell (GDD §8). Shared by Board.clearLines and the Laser,
// which "acts like a normal line clear" (§8 interaction table).
import type { Cell, MoveResult } from './types';

export type Destroyed = MoveResult['destroyed'];

export const noDestroyed = (): Destroyed => ({
  blocks: 0,
  asteroids: 0,
  crystals: 0,
  iceBroken: 0,
  holesClosed: 0,
});

/** Collected crystal: +20 (no multiplier), by any source (GDD §7, §8). */
export const CRYSTAL_POINTS = 20;

export interface LineHit {
  /** The cell after the hit: empty, or a normal block when ice lost its layer. */
  after: Cell;
  /** Points for this cell (crystals only). */
  points: number;
}

/**
 * One line-clear hit on a filled cell, counted into `destroyed`:
 * - block: removed (`blocks` +1);
 * - asteroid: removed (`asteroids` +1);
 * - ice: loses its layer and stays as a normal block of the same colour (`iceBroken` +1);
 *   the next hit removes that block like any other;
 * - crystal: collected and removed (`crystals` +1, +20 points).
 * Black holes are never filled, so a line through one never clears; the Laser handles them
 * itself (PowerUps.applyLaser). Callers must hit a cell at most once per clear, so a cell in
 * a cleared row and a cleared column takes one hit.
 */
export function lineHit(cell: Cell, destroyed: Destroyed): LineHit {
  switch (cell.kind) {
    case 'ice':
      destroyed.iceBroken++;
      return { after: { kind: 'block', ...(cell.color ? { color: cell.color } : {}) }, points: 0 };
    case 'asteroid':
      destroyed.asteroids++;
      return { after: { kind: 'empty' }, points: 0 };
    case 'crystal':
      destroyed.crystals++;
      return { after: { kind: 'empty' }, points: CRYSTAL_POINTS };
    case 'block':
      destroyed.blocks++;
      return { after: { kind: 'empty' }, points: 0 };
    default:
      return { after: { ...cell }, points: 0 };
  }
}
