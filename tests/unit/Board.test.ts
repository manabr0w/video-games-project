import { describe, expect, it } from 'vitest';
import { Board, BOARD_SIZE } from '../../src/core/Board';
import { getShape } from '../../src/core/Shapes';
import { lineHit, noDestroyed } from '../../src/core/CellRules';
import type { Cell } from '../../src/core/types';

const CHECKER = Array.from({ length: 8 }, (_, r) =>
  Array.from({ length: 8 }, (_, c) => ((r + c) % 2 === 0 ? 1 : 0)),
);

describe('Board (GDD 6.1, 6.3)', () => {
  it('is 8x8 and starts empty', () => {
    const b = new Board();
    expect(BOARD_SIZE).toBe(8);
    expect(b.isEmpty()).toBe(true);
    const m = b.toMatrix();
    expect(m).toHaveLength(8);
    expect(m.every((r) => r.length === 8 && r.every((v) => v === 0))).toBe(true);
  });

  it('canPlace respects the board edges', () => {
    const b = new Board();
    const i4 = getShape('i4_0'); // horizontal 1x4
    expect(b.canPlace(i4, 0, 0)).toBe(true);
    expect(b.canPlace(i4, 7, 4)).toBe(true);
    expect(b.canPlace(i4, 7, 5)).toBe(false);
    expect(b.canPlace(i4, -1, 0)).toBe(false);
    expect(b.canPlace(i4, 0, -1)).toBe(false);
    expect(b.canPlace(i4, 8, 0)).toBe(false);
  });

  it('canPlace rejects occupied cells and holes', () => {
    const b = new Board();
    b.setCell(3, 3, { kind: 'block', color: 'cyan' });
    const o2 = getShape('o2_0');
    expect(b.canPlace(o2, 2, 2)).toBe(false);
    expect(b.canPlace(o2, 3, 4)).toBe(true);
    b.setCell(5, 5, { kind: 'hole', holeCharge: 3 });
    expect(b.canPlace(o2, 4, 4)).toBe(false);
    expect(b.isFilled(5, 5)).toBe(false);
  });

  it('place puts coloured blocks and returns the number of cells', () => {
    const b = new Board();
    const n = b.place(getShape('t_0'), 1, 1);
    expect(n).toBe(4);
    expect(b.filledCount()).toBe(4);
    expect(b.getCell(1, 1).kind).toBe('block');
    expect(b.getCell(1, 1).color).toBe('violet');
    expect(() => b.place(getShape('t_0'), 1, 1)).toThrow();
  });

  it('finds and clears a full row', () => {
    const b = new Board();
    for (let c = 0; c < 8; c++) b.setCell(4, c, { kind: 'block', color: 'lime' });
    const lines = b.findFullLines();
    expect(lines).toEqual({ rows: [4], cols: [] });
    const cleared = b.clearLines(lines);
    expect(cleared.blocks).toBe(8);
    expect(b.isEmpty()).toBe(true);
  });

  it('finds and clears a full column', () => {
    const b = new Board();
    for (let r = 0; r < 8; r++) b.setCell(r, 6, { kind: 'block', color: 'lime' });
    expect(b.findFullLines()).toEqual({ rows: [], cols: [6] });
    b.clearLines(b.findFullLines());
    expect(b.isEmpty()).toBe(true);
  });

  it('clears a row and a column simultaneously (cross) without double counting', () => {
    const b = new Board();
    for (let i = 0; i < 8; i++) {
      b.setCell(2, i, { kind: 'block', color: 'cyan' });
      b.setCell(i, 5, { kind: 'block', color: 'cyan' });
    }
    b.setCell(7, 0, { kind: 'block', color: 'orange' });
    const lines = b.findFullLines();
    expect(lines).toEqual({ rows: [2], cols: [5] });
    const res = b.clearLines(lines);
    expect(res.blocks).toBe(15);
    expect(b.filledCount()).toBe(1);
    expect(b.getCell(7, 0).kind).toBe('block');
  });

  it('an open hole blocks a line', () => {
    const b = new Board();
    for (let c = 0; c < 8; c++) b.setCell(0, c, { kind: 'block', color: 'cyan' });
    b.setCell(0, 3, { kind: 'hole', holeCharge: 3 });
    expect(b.findFullLines().rows).toEqual([]);
  });

  it('fitsAnywhere detects whether a shape has a legal position', () => {
    const b = new Board();
    expect(b.fitsAnywhere(getShape('o3_0'))).toBe(true);
    b.fromMatrix(CHECKER);
    expect(b.fitsAnywhere(getShape('dot_0'))).toBe(true);
    expect(b.fitsAnywhere(getShape('i2_0'))).toBe(false);
    expect(b.fitsAnywhere(getShape('o2_0'))).toBe(false);
  });

  it('fromMatrix/toMatrix round-trip and validates dimensions', () => {
    const b = new Board();
    const m = Array.from({ length: 8 }, (_, r) =>
      Array.from({ length: 8 }, (_, c) => ((r + c) % 3 === 0 ? 1 : 0)),
    );
    b.fromMatrix(m);
    expect(b.toMatrix()).toEqual(m);
    expect(() => b.fromMatrix([[1]])).toThrow();
  });

  it('clone is independent', () => {
    const b = new Board();
    b.setCell(0, 0, { kind: 'block', color: 'cyan' });
    const c = b.clone();
    c.setCell(1, 1, { kind: 'block', color: 'cyan' });
    expect(b.filledCount()).toBe(1);
    expect(c.filledCount()).toBe(2);
  });

  it('getCell/setCell guard against out of range', () => {
    const b = new Board();
    expect(() => b.getCell(8, 0)).toThrow();
    expect(() => b.setCell(0, -1, { kind: 'empty' })).toThrow();
  });
});

describe('Board — special cells in line clears (GDD §8)', () => {
  const block: Cell = { kind: 'block', color: 'lime' };
  /** Fills row `r` with blocks, then puts the given special cells on it. */
  const row = (b: Board, r: number, special: Array<[number, Cell]> = []) => {
    for (let c = 0; c < 8; c++) b.setCell(r, c, block);
    for (const [c, cell] of special) b.setCell(r, c, cell);
  };

  it('asteroids, ice and crystals count as filled; a line of them clears', () => {
    const b = new Board();
    row(b, 0, [
      [0, { kind: 'asteroid' }],
      [1, { kind: 'ice', color: 'cyan' }],
      [2, { kind: 'crystal' }],
    ]);
    expect(b.findFullLines().rows).toEqual([0]);
  });

  it('asteroid: destroyed by the clear', () => {
    const b = new Board();
    row(b, 3, [[4, { kind: 'asteroid' }]]);
    const res = b.clearLines(b.findFullLines());
    expect(res.destroyed).toMatchObject({ blocks: 7, asteroids: 1 });
    expect(res.blocks).toBe(7);
    expect(b.getCell(3, 4).kind).toBe('empty');
    expect(res.cells.find((c) => c.col === 4)!.kind).toBe('asteroid');
  });

  it('crystal: collected for +20 points', () => {
    const b = new Board();
    row(b, 1, [
      [0, { kind: 'crystal' }],
      [7, { kind: 'crystal' }],
    ]);
    const res = b.clearLines(b.findFullLines());
    expect(res.destroyed.crystals).toBe(2);
    expect(res.points).toBe(40);
    expect(b.isEmpty()).toBe(true);
  });

  it('ice needs two clears: first leaves a normal block of the same colour', () => {
    const b = new Board();
    row(b, 5, [[2, { kind: 'ice', color: 'orange', iceHp: 2 }]]);
    const first = b.clearLines(b.findFullLines());
    expect(first.destroyed).toMatchObject({ iceBroken: 1, blocks: 7 });
    expect(first.damaged).toEqual([{ row: 5, col: 2, color: 'orange', kind: 'ice' }]);
    expect(first.cells).toHaveLength(7);
    expect(b.getCell(5, 2)).toEqual({ kind: 'block', color: 'orange' });
    expect(b.isFilled(5, 2)).toBe(true);
    expect(b.isEmpty()).toBe(false);

    row(b, 5, [[2, b.getCell(5, 2)]]);
    const second = b.clearLines(b.findFullLines());
    expect(second.destroyed).toMatchObject({ iceBroken: 0, blocks: 8 });
    expect(b.isEmpty()).toBe(true);
  });

  it('ice in a cleared row AND column takes only one hit', () => {
    const b = new Board();
    for (let i = 0; i < 8; i++) {
      b.setCell(4, i, block);
      b.setCell(i, 4, block);
    }
    b.setCell(4, 4, { kind: 'ice', color: 'violet' });
    const lines = b.findFullLines();
    expect(lines).toEqual({ rows: [4], cols: [4] });
    const res = b.clearLines(lines);
    expect(res.destroyed.iceBroken).toBe(1);
    expect(res.destroyed.blocks).toBe(14);
    expect(b.getCell(4, 4)).toEqual({ kind: 'block', color: 'violet' });
    expect(b.filledCount()).toBe(1);
  });

  it('lineHit leaves empty and hole cells as they are', () => {
    const d = noDestroyed();
    expect(lineHit({ kind: 'empty' }, d).after).toEqual({ kind: 'empty' });
    expect(lineHit({ kind: 'hole', holeCharge: 2 }, d).after).toEqual({
      kind: 'hole',
      holeCharge: 2,
    });
    expect(lineHit({ kind: 'ice' }, d).after).toEqual({ kind: 'block' });
    expect(d).toEqual({ ...noDestroyed(), iceBroken: 1 });
  });
});
