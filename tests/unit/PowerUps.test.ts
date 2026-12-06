import { describe, expect, it } from 'vitest';
import { Board } from '../../src/core/Board';
import {
  applyBomb,
  applyLaser,
  bombZone,
  canBomb,
  canLaser,
  canRotate,
  INVENTORY_CAP,
  POWER_UP_PRICES,
} from '../../src/core/PowerUps';
import { getShape, SHAPES } from '../../src/core/Shapes';
import type { Cell } from '../../src/core/types';

const block: Cell = { kind: 'block', color: 'cyan' };

const boardWith = (cells: Array<[number, number, Cell]>): Board => {
  const b = new Board();
  for (const [r, c, cell] of cells) b.setCell(r, c, cell);
  return b;
};

describe('PowerUps — constants (GDD §9, §11)', () => {
  it('inventory cap is 3 and prices are 60 / 50 / 30 / 30', () => {
    expect(INVENTORY_CAP).toBe(3);
    expect(POWER_UP_PRICES).toEqual({ bomb: 60, laser: 50, reroll: 30, rotate: 30 });
  });
});

describe('Bomb (GDD §9, §8)', () => {
  it('zone is 3x3 inside the board and clipped at edges and corners', () => {
    expect(bombZone(4, 4)).toHaveLength(9);
    expect(bombZone(0, 4)).toHaveLength(6);
    expect(bombZone(0, 0)).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ]);
    expect(bombZone(7, 7)).toHaveLength(4);
  });

  it('destroys every block in the zone, +2 per destroyed cell', () => {
    const b = new Board();
    b.fromMatrix(Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 1)));
    const e = applyBomb(b, 3, 3)!;
    expect(e.destroyed.blocks).toBe(9);
    expect(e.points).toBe(18);
    expect(e.cells).toHaveLength(9);
    for (const [r, c] of bombZone(3, 3)) expect(b.getCell(r, c).kind).toBe('empty');
    expect(b.filledCount()).toBe(64 - 9);
  });

  it('counts only filled cells in a partly empty, clipped zone', () => {
    const b = boardWith([
      [0, 0, block],
      [1, 1, block],
      [2, 2, block], // outside the zone of (0, 0)
    ]);
    const e = applyBomb(b, 0, 0)!;
    expect(e.destroyed.blocks).toBe(2);
    expect(e.points).toBe(4);
    expect(e.cells.map((x) => [x.row, x.col])).toEqual([
      [0, 0],
      [1, 1],
    ]);
    expect(b.getCell(2, 2).kind).toBe('block');
  });

  it('destroys asteroids (+2) and ice fully (+2, +1 ice goal)', () => {
    const b = boardWith([
      [2, 2, { kind: 'asteroid' }],
      [2, 3, { kind: 'ice', color: 'violet', iceHp: 2 }],
    ]);
    const e = applyBomb(b, 2, 2)!;
    expect(e.destroyed).toMatchObject({ asteroids: 1, iceBroken: 1, blocks: 0 });
    expect(e.points).toBe(4);
    expect(b.getCell(2, 3).kind).toBe('empty');
  });

  it('collects crystals for +20 each (not +2)', () => {
    const b = boardWith([
      [5, 5, { kind: 'crystal' }],
      [5, 6, block],
    ]);
    const e = applyBomb(b, 5, 5)!;
    expect(e.destroyed.crystals).toBe(1);
    expect(e.points).toBe(20 + 2);
  });

  it('closes a black hole at once, whatever its charge, without points', () => {
    const b = boardWith([[4, 4, { kind: 'hole', holeCharge: 3 }]]);
    const e = applyBomb(b, 3, 3)!;
    expect(e.destroyed.holesClosed).toBe(1);
    expect(e.points).toBe(0);
    expect(b.getCell(4, 4).kind).toBe('empty');
  });

  it('records each affected cell before and after', () => {
    const b = boardWith([[0, 0, { kind: 'crystal' }]]);
    const e = applyBomb(b, 0, 0)!;
    expect(e.cells).toEqual([
      { row: 0, col: 0, before: { kind: 'crystal' }, after: { kind: 'empty' } },
    ]);
  });

  it('invalid targets change nothing and return null', () => {
    const b = boardWith([[0, 0, block]]);
    expect(canBomb(b, 6, 6)).toBe(false); // nothing in the zone
    expect(applyBomb(b, 6, 6)).toBeNull();
    expect(canBomb(b, -1, 0)).toBe(false);
    expect(applyBomb(b, 8, 8)).toBeNull();
    expect(b.getCell(0, 0).kind).toBe('block');
    expect(canBomb(b, 1, 1)).toBe(true);
  });
});

describe('Laser (GDD §9, §8)', () => {
  it('clears a full row: +10, every block destroyed', () => {
    const b = new Board();
    for (let c = 0; c < 8; c++) b.setCell(2, c, block);
    const e = applyLaser(b, 'row', 2)!;
    expect(e.points).toBe(10);
    expect(e.destroyed.blocks).toBe(8);
    expect(b.isEmpty()).toBe(true);
  });

  it('clears a partly filled column: still +10 for the line', () => {
    const b = boardWith([
      [0, 5, block],
      [6, 5, block],
      [6, 4, block],
    ]);
    const e = applyLaser(b, 'col', 5)!;
    expect(e.points).toBe(10);
    expect(e.destroyed.blocks).toBe(2);
    expect(e.cells).toHaveLength(2);
    expect(b.getCell(6, 4).kind).toBe('block');
  });

  it('ice loses its layer and stays as a normal block (+1 ice goal, keeps colour)', () => {
    const b = boardWith([[3, 0, { kind: 'ice', color: 'orange', iceHp: 2 }]]);
    const e = applyLaser(b, 'row', 3)!;
    expect(e.destroyed.iceBroken).toBe(1);
    expect(e.destroyed.blocks).toBe(0);
    expect(b.getCell(3, 0)).toEqual({ kind: 'block', color: 'orange' });
    expect(b.isFilled(3, 0)).toBe(true);
    // A second laser destroys the remaining block.
    expect(applyLaser(b, 'row', 3)!.destroyed.blocks).toBe(1);
    expect(b.getCell(3, 0).kind).toBe('empty');
  });

  it('ice without a colour becomes a block without a colour', () => {
    const b = boardWith([[3, 0, { kind: 'ice' }]]);
    applyLaser(b, 'col', 0);
    expect(b.getCell(3, 0)).toEqual({ kind: 'block' });
  });

  it('collects crystals (+20) and destroys asteroids', () => {
    const b = boardWith([
      [1, 1, { kind: 'crystal' }],
      [1, 2, { kind: 'crystal' }],
      [1, 3, { kind: 'asteroid' }],
    ]);
    const e = applyLaser(b, 'row', 1)!;
    expect(e.destroyed).toMatchObject({ crystals: 2, asteroids: 1 });
    expect(e.points).toBe(10 + 40);
    expect(b.isEmpty()).toBe(true);
  });

  it('a hole on the line loses 1 charge and closes at 0 (default charge 3)', () => {
    const b = boardWith([[4, 4, { kind: 'hole' }]]);
    expect(applyLaser(b, 'row', 4)!.destroyed.holesClosed).toBe(0);
    expect(b.getCell(4, 4)).toEqual({ kind: 'hole', holeCharge: 2 });
    applyLaser(b, 'col', 4);
    expect(b.getCell(4, 4)).toEqual({ kind: 'hole', holeCharge: 1 });
    const e = applyLaser(b, 'row', 4)!;
    expect(e.destroyed.holesClosed).toBe(1);
    expect(b.getCell(4, 4).kind).toBe('empty');
  });

  it('a hole next to the line is not affected', () => {
    const b = boardWith([
      [4, 4, { kind: 'hole', holeCharge: 3 }],
      [3, 0, block],
    ]);
    applyLaser(b, 'row', 3);
    expect(b.getCell(4, 4)).toEqual({ kind: 'hole', holeCharge: 3 });
  });

  it('invalid targets change nothing and return null', () => {
    const b = boardWith([[0, 0, block]]);
    expect(canLaser(b, 'row', 5)).toBe(false); // empty line
    expect(applyLaser(b, 'row', 5)).toBeNull();
    expect(canLaser(b, 'row', 8)).toBe(false);
    expect(canLaser(b, 'col', -1)).toBe(false);
    expect(canLaser(b, 'col', 1.5)).toBe(false);
    expect(canLaser(b, 'diag' as 'row', 0)).toBe(false);
    expect(b.getCell(0, 0).kind).toBe('block');
    expect(canLaser(b, 'col', 0)).toBe(true);
  });
});

describe('Rotate availability (GDD §6.2)', () => {
  it('is unavailable for 1x1, 2x2, 3x3 and for an empty slot', () => {
    expect(canRotate(getShape('dot_0'))).toBe(false);
    expect(canRotate(getShape('o2_0'))).toBe(false);
    expect(canRotate(getShape('o3_0'))).toBe(false);
    expect(canRotate(null)).toBe(false);
    expect(canRotate(undefined)).toBe(false);
  });

  it('is available for every other family', () => {
    const single = new Set(['dot', 'o2', 'o3']);
    for (const s of SHAPES) expect(canRotate(s)).toBe(!single.has(s.family));
  });
});
