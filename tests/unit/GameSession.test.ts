import { describe, expect, it, vi } from 'vitest';
import { GameSession } from '../../src/core/GameSession';

const emptyMatrix = () => Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 0));
const fullMatrix = () => Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 1));

describe('GameSession — endless mode (GDD 6.5, 10.4)', () => {
  it('starts with an empty board, 3 pieces, score 0', () => {
    const s = new GameSession(null, null, 1);
    expect(s.board.isEmpty()).toBe(true);
    expect(s.tray).toHaveLength(3);
    expect(s.tray.every((p) => p !== null)).toBe(true);
    expect(s.score).toBe(0);
    expect(s.moves).toBe(0);
    expect(s.gameOver).toBe(false);
    expect(s.seed).toBe(1);
  });

  it('the same seed gives the same tray', () => {
    const a = new GameSession(null, null, 77);
    const b = new GameSession(null, null, 77);
    expect(a.tray.map((p) => p?.id)).toEqual(b.tray.map((p) => p?.id));
  });

  it('uses a random seed when none is given', () => {
    const s = new GameSession(null, null);
    expect(Number.isInteger(s.seed)).toBe(true);
  });

  it('rejects campaign levels in the MVP', () => {
    expect(
      () =>
        new GameSession(
          {
            id: 1,
            world: 1,
            titleKey: 'x',
            seed: 1,
            difficulty: 'easy',
            goals: [],
            moves: 1,
            stars: [0, 1, 2],
            board: [],
            startPowerUps: [],
            tutorial: null,
            reward: null,
          },
          null,
        ),
    ).toThrow();
  });

  it('valid placement: +1 per cell, moves +1, piece leaves the tray (TC-01)', () => {
    const s = new GameSession(null, null, 1);
    s.setTray(['t_0', 'dot_0', 'i2_0']);
    const placed = vi.fn();
    s.on('placed', placed);
    const r = s.place(0, 0, 0);
    expect(r.placed).toBe(true);
    expect(r.points).toBe(4);
    expect(s.score).toBe(4);
    expect(s.moves).toBe(1);
    expect(s.tray[0]).toBeNull();
    expect(placed).toHaveBeenCalledOnce();
  });

  it('invalid placement changes nothing (TC-02)', () => {
    const s = new GameSession(null, null, 1);
    s.setTray(['o2_0', 'dot_0', 'i2_0']);
    const m = emptyMatrix();
    m[0]![0] = 1;
    s.setBoard(m);
    expect(s.canPlace(0, 0, 0)).toBe(false);
    const r = s.place(0, 0, 0);
    expect(r.placed).toBe(false);
    expect(s.score).toBe(0);
    expect(s.moves).toBe(0);
    expect(s.tray[0]?.id).toBe('o2_0');
    expect(s.place(0, 7, 7).placed).toBe(false); // outside
    expect(s.place(5, 0, 0).placed).toBe(false); // bad tray index
  });

  it('cannot place from an empty slot', () => {
    const s = new GameSession(null, null, 1);
    s.setTray(['dot_0', null, 'dot_0']);
    expect(s.canPlace(1, 0, 0)).toBe(false);
    expect(s.place(1, 0, 0).placed).toBe(false);
  });

  it('row + column in one move: both cleared, +30·m (TC-03)', () => {
    const s = new GameSession(null, null, 1);
    const m = emptyMatrix();
    for (let i = 0; i < 8; i++) {
      if (i !== 7) m[7]![i] = 1; // row 7 missing (7,7)
      if (i !== 7) m[i]![7] = 1; // col 7 missing (7,7)
    }
    m[0]![0] = 1; // keep a block so no Perfect Clear
    s.setBoard(m);
    s.setTray(['dot_0', 'o3_0', 'o3_0']);
    const cleared = vi.fn();
    s.on('linesCleared', cleared);
    const r = s.place(0, 7, 7);
    expect(r.clearedRows).toEqual([7]);
    expect(r.clearedCols).toEqual([7]);
    expect(r.streak).toBe(1);
    expect(r.multiplier).toBe(1);
    expect(r.points).toBe(1 + 30);
    expect(r.perfectClear).toBe(false);
    expect(r.destroyed.blocks).toBe(15);
    expect(s.board.filledCount()).toBe(1);
    expect(cleared).toHaveBeenCalledOnce();
  });

  it('Perfect Clear gives +300', () => {
    const s = new GameSession(null, null, 1);
    const m = emptyMatrix();
    for (let c = 0; c < 7; c++) m[3]![c] = 1;
    s.setBoard(m);
    s.setTray(['dot_0', 'o3_0', 'o3_0']);
    const r = s.place(0, 3, 7);
    expect(r.perfectClear).toBe(true);
    expect(r.points).toBe(1 + 10 + 300);
    expect(s.board.isEmpty()).toBe(true);
  });

  it('streak multiplier applies across consecutive clearing moves', () => {
    const s = new GameSession(null, null, 1);
    const m = emptyMatrix();
    for (let c = 0; c < 7; c++) {
      m[0]![c] = 1;
      m[1]![c] = 1;
    }
    m[5]![5] = 1;
    s.setBoard(m);
    s.setTray(['dot_0', 'dot_0', 'o3_0']);
    expect(s.place(0, 0, 7).points).toBe(11); // s=1, m=1
    const r = s.place(1, 1, 7); // s=2, m=1.25 → 12
    expect(r.streak).toBe(2);
    expect(r.multiplier).toBe(1.25);
    expect(r.points).toBe(1 + 12);
    expect(s.streak).toBe(2);
  });

  it('a new set of 3 appears when the tray is used up (TC-04)', () => {
    const s = new GameSession(null, null, 5);
    s.setTray(['dot_0', 'dot_0', 'dot_0']);
    const refill = vi.fn();
    s.on('trayRefilled', refill);
    s.place(0, 0, 0);
    s.place(1, 0, 2);
    expect(refill).not.toHaveBeenCalled();
    s.place(2, 0, 4);
    expect(refill).toHaveBeenCalledOnce();
    expect(s.tray.every((p) => p !== null)).toBe(true);
    expect(s.tray.some((p) => p && s.board.fitsAnywhere(p))).toBe(true);
  });

  it('game over when no tray piece fits after a move (TC-05)', () => {
    const s = new GameSession(null, null, 1);
    // Checkerboard: only isolated single cells are free, no line is full.
    const m = Array.from({ length: 8 }, (_, r) =>
      Array.from({ length: 8 }, (_, c) => ((r + c) % 2 === 1 ? 1 : 0)),
    );
    s.setBoard(m);
    s.setTray(['dot_0', 'i2_0', 'o2_0']);
    const lose = vi.fn();
    s.on('lose', lose);
    const r = s.place(0, 0, 0);
    expect(r.placed).toBe(true);
    expect(r.clearedRows).toEqual([]);
    expect(r.clearedCols).toEqual([]);
    // remaining: i2, o2 — no two adjacent free cells exist
    expect(s.gameOver).toBe(true);
    expect(lose).toHaveBeenCalledOnce();
    // no more moves after game over
    expect(s.place(1, 0, 0).placed).toBe(false);
  });

  it('checkGameOver() re-evaluates the tray against the board', () => {
    const s = new GameSession(null, null, 1);
    s.setBoard(fullMatrix());
    expect(s.checkGameOver()).toBe(true);
    expect(s.gameOver).toBe(true);
  });

  it('difficulty follows the score in endless mode', () => {
    const s = new GameSession(null, null, 1);
    expect(s.difficulty).toBe('easy');
    s.setScore(800);
    expect(s.difficulty).toBe('normal');
    s.setScore(2000);
    expect(s.difficulty).toBe('hard');
  });

  it('off() removes a handler; setTray validates length', () => {
    const s = new GameSession(null, null, 1);
    const h = vi.fn();
    s.on('placed', h);
    s.off('placed', h);
    s.setTray(['dot_0', 'dot_0', 'dot_0']);
    s.place(0, 0, 0);
    expect(h).not.toHaveBeenCalled();
    expect(() => s.setTray(['dot_0'])).toThrow();
  });

  it('a move without clear counts as a miss and breaks the streak after 3', () => {
    const s = new GameSession(null, null, 1);
    const m = emptyMatrix();
    for (let c = 0; c < 7; c++) m[0]![c] = 1;
    m[6]![6] = 1;
    s.setBoard(m);
    s.setTray(['dot_0', 'dot_0', 'dot_0']);
    s.place(0, 0, 7);
    expect(s.streak).toBe(1);
    s.place(1, 3, 3);
    s.place(2, 3, 5);
    s.setTray(['dot_0', 'dot_0', 'dot_0']);
    expect(s.streak).toBe(1);
    s.place(0, 4, 4);
    expect(s.streak).toBe(0);
  });
});
