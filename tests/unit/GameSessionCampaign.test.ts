import { describe, expect, it, vi } from 'vitest';
import { GameSession, type LosePayload, type WinPayload } from '../../src/core/GameSession';
import type { GoalState } from '../../src/core/Goals';
import { LevelError } from '../../src/core/LevelLoader';
import type { Inventory, LevelData } from '../../src/core/types';
import { storeSessionInventory } from '../../src/services/Economy';
import { defaultSave } from '../../src/services/SaveService';

const EMPTY_ROW = '........';

/** A world-1 level; `rows` replaces board rows by index. */
const level = (patch: Partial<LevelData> = {}, rows: Record<number, string> = {}): LevelData => ({
  id: 3,
  world: 1,
  titleKey: 'level.3.title',
  seed: 3001,
  difficulty: 'easy',
  goals: [{ type: 'score', target: 1000 }],
  moves: 20,
  stars: [0, 5, 9],
  board: Array.from({ length: 8 }, (_, r) => rows[r] ?? EMPTY_ROW),
  startPowerUps: [],
  tutorial: null,
  reward: null,
  ...patch,
});

const inv = (p: Partial<Inventory> = {}): Inventory => ({
  bomb: 0,
  laser: 0,
  reroll: 0,
  rotate: 0,
  ...p,
});

const checker = () =>
  Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => ((r + c) % 2 ? 1 : 0)));

/** A session with three 1x1 pieces in the tray. */
const start = (lv: LevelData, inventory: Inventory | null = null) => {
  const s = new GameSession(lv, inventory, 999);
  s.setTray(['dot_0', 'dot_0', 'dot_0']);
  return s;
};

describe('GameSession campaign — start (GDD §10.1, §10.2)', () => {
  it('board, seed, difficulty, moves and goals come from the level', () => {
    const lv = level({ difficulty: 'normal', goals: [{ type: 'asteroids' }] }, { 0: 'A#IC....' });
    const s = new GameSession(lv, null, 123);
    expect(s.level).toEqual(lv);
    expect(s.seed).toBe(3001); // the seed argument is ignored
    expect(s.difficulty).toBe('normal');
    s.setScore(5000);
    expect(s.difficulty).toBe('normal'); // not driven by the score
    expect(s.movesLeft).toBe(20);
    expect(s.board.getCell(0, 0).kind).toBe('asteroid');
    expect(s.board.getCell(0, 2)).toEqual({ kind: 'ice', color: 'cyan' });
    expect(s.goals).toEqual([{ type: 'asteroids', target: 1, current: 0, done: false }]);
    expect(s.won).toBe(false);
    expect(s.tray.every((p) => p !== null)).toBe(true);
  });

  it('the same level always deals the same pieces', () => {
    const a = new GameSession(level(), null);
    const b = new GameSession(level(), null, 42);
    expect(a.tray.map((p) => p?.id)).toEqual(b.tray.map((p) => p?.id));
  });

  it('endless mode has no level, goals or move limit', () => {
    const s = new GameSession(null, null, 1);
    expect(s.level).toBeNull();
    expect(s.goals).toBeNull();
    expect(s.movesLeft).toBeNull();
    expect(s.levelPowerUps).toEqual(inv());
  });

  it('an invalid level throws a LevelError; black holes are rejected', () => {
    expect(() => new GameSession(level({ moves: 0 }), null)).toThrow(LevelError);
    expect(() => new GameSession(level({}, { 0: '...H....' }), null)).toThrow(/black holes/);
  });
});

describe('GameSession campaign — special cells in moves (GDD §8)', () => {
  it('crystal: +20 without the streak multiplier', () => {
    const s = start(level({}, { 0: 'C######.', 1: '#######.', 5: '...#....' }));
    expect(s.place(0, 1, 7).points).toBe(1 + 10); // s = 1
    const r = s.place(1, 0, 7); // s = 2, m = 1.25
    expect(r.multiplier).toBe(1.25);
    expect(r.crystalPoints).toBe(20);
    expect(r.linePoints).toBe(12);
    expect(r.points).toBe(1 + 12 + 20);
    expect(r.destroyed).toMatchObject({ crystals: 1, blocks: 7 }); // 6 + the placed 1x1
    expect(s.score).toBe(11 + 33);
  });

  it('ice needs two clears; the first leaves a block, so no Perfect Clear', () => {
    const s = start(level({}, { 0: 'I######.' }));
    const first = s.place(0, 0, 7);
    expect(first.destroyed).toMatchObject({ iceBroken: 1, blocks: 7 });
    expect(first.damagedCells).toEqual([{ row: 0, col: 0, color: 'cyan', kind: 'ice' }]);
    expect(first.clearedCells).toHaveLength(7);
    expect(first.perfectClear).toBe(false);
    expect(s.board.getCell(0, 0)).toEqual({ kind: 'block', color: 'cyan' });

    for (let c = 1; c < 7; c++) s.board.setCell(0, c, { kind: 'block', color: 'lime' });
    const second = s.place(1, 0, 7);
    expect(second.destroyed).toMatchObject({ iceBroken: 0, blocks: 8 });
    expect(second.perfectClear).toBe(true);
    expect(s.board.isEmpty()).toBe(true);
  });

  it('ice in a cleared row and column takes one hit', () => {
    const rows: Record<number, string> = {};
    for (let r = 0; r < 7; r++) rows[r] = r === 3 ? '###I###.' : '...#....';
    const s = start(level({}, rows));
    // Column 3 is full once (7,3) is set; the 1x1 at (3,7) completes row 3, so both clear.
    s.board.setCell(7, 3, { kind: 'block', color: 'lime' });
    s.board.setCell(3, 7, { kind: 'empty' });
    const r = s.place(0, 3, 7);
    expect(r.clearedRows).toEqual([3]);
    expect(r.clearedCols).toEqual([3]);
    expect(r.destroyed.iceBroken).toBe(1);
    expect(s.board.getCell(3, 3)).toEqual({ kind: 'block', color: 'cyan' });
  });

  it('Perfect Clear only when no filled cell is left (crystals count as filled)', () => {
    const s = start(level({}, { 0: 'C######.' }));
    const r = s.place(0, 0, 7);
    expect(r.perfectClear).toBe(true);
    expect(r.points).toBe(1 + 10 + 300 + 20);
    const t = start(level({}, { 0: '#######.', 4: '..A.....' }));
    expect(t.place(0, 0, 7).perfectClear).toBe(false);
  });
});

describe('GameSession campaign — goals, win and lose (GDD §6.5)', () => {
  it('emits goalProgress and wins when the last asteroid is destroyed', () => {
    const s = start(level({ goals: [{ type: 'asteroids' }] }, { 0: 'A######.', 5: '...#....' }));
    const progress = vi.fn();
    const win = vi.fn();
    s.on('goalProgress', progress);
    s.on('win', win);
    s.place(0, 0, 7);
    expect(progress).toHaveBeenCalledWith([
      { type: 'asteroids', target: 1, current: 1, done: true },
    ] satisfies GoalState[]);
    expect(win).toHaveBeenCalledWith({ score: 11, movesLeft: 19, stars: 3 } satisfies WinPayload);
    expect(s.won).toBe(true);
    expect(s.gameOver).toBe(true);
    expect(s.place(1, 3, 3).placed).toBe(false);
  });

  it('no goalProgress event when nothing changed', () => {
    const s = start(level({ goals: [{ type: 'lines', target: 2 }] }));
    const progress = vi.fn();
    s.on('goalProgress', progress);
    s.place(0, 3, 3);
    expect(progress).not.toHaveBeenCalled();
  });

  it('wins on the last move: the goal beats the move limit (1 star)', () => {
    const lv = level(
      { goals: [{ type: 'lines', target: 1 }], moves: 3, stars: [0, 1, 2] },
      { 0: '#######.' },
    );
    const s = start(lv);
    const win = vi.fn();
    const lose = vi.fn();
    s.on('win', win);
    s.on('lose', lose);
    s.place(0, 5, 5);
    s.place(1, 5, 6);
    expect(s.movesLeft).toBe(1);
    s.place(2, 0, 7);
    expect(s.movesLeft).toBe(0);
    expect(win).toHaveBeenCalledWith({ score: 1 + 1 + 11, movesLeft: 0, stars: 1 });
    expect(lose).not.toHaveBeenCalled();
  });

  it('stars follow the moves left', () => {
    const lv = level(
      { goals: [{ type: 'lines', target: 1 }], moves: 12, stars: [0, 5, 9] },
      { 0: '#######.' },
    );
    const s = start(lv);
    const win = vi.fn();
    s.on('win', win);
    s.place(0, 5, 5);
    s.place(1, 5, 6); // 10 moves left after the next move
    s.place(2, 4, 4);
    s.setTray(['dot_0', 'dot_0', 'dot_0']);
    s.place(0, 0, 7); // movesLeft 8 → 2 stars
    expect(win).toHaveBeenCalledWith(expect.objectContaining({ movesLeft: 8, stars: 2 }));
  });

  it('loses when the moves run out with goals unfinished (reason moves)', () => {
    const s = start(level({ goals: [{ type: 'lines', target: 1 }], moves: 3, stars: [0, 1, 2] }));
    const lose = vi.fn();
    s.on('lose', lose);
    s.place(0, 0, 0);
    s.place(1, 2, 2);
    expect(lose).not.toHaveBeenCalled();
    s.place(2, 4, 4);
    expect(lose).toHaveBeenCalledWith({ score: 3, reason: 'moves' } satisfies LosePayload);
    expect(s.gameOver).toBe(true);
    expect(s.won).toBe(false);
    expect(s.goals![0]!.done).toBe(false);
  });

  it('the move limit is checked before "nothing fits" (step 8 before 9)', () => {
    const s = start(level({ moves: 3, stars: [0, 1, 2] }));
    const lose = vi.fn();
    s.on('lose', lose);
    s.place(0, 0, 0);
    s.place(1, 0, 2);
    s.setBoard(checker());
    s.setTray(['dot_0', 'i2_0', 'o2_0']);
    s.place(0, 0, 0);
    expect(lose).toHaveBeenCalledOnce();
    expect(lose).toHaveBeenCalledWith(expect.objectContaining({ reason: 'moves' }));
  });

  it('nothing fits without power-ups → lose noSpace; with power-ups → stuck', () => {
    const a = start(level());
    a.setBoard(checker());
    a.setTray(['dot_0', 'i2_0', 'o2_0']);
    a.place(0, 0, 0);
    expect(a.gameOver).toBe(true);

    const b = start(level({ startPowerUps: ['reroll'] }));
    b.setBoard(checker());
    b.setTray(['dot_0', 'i2_0', 'o2_0']);
    b.place(0, 0, 0);
    expect(b.stuck).toBe(true);
    expect(b.gameOver).toBe(false);
  });
});

describe('GameSession campaign — power-ups (GDD §9, D-44)', () => {
  it('Laser lines count for the lines goal and can win without spending a move', () => {
    const lv = level(
      { goals: [{ type: 'lines', target: 1 }], startPowerUps: ['laser'] },
      { 3: '##......' },
    );
    const s = new GameSession(lv, null);
    const win = vi.fn();
    s.on('win', win);
    const e = s.usePowerUp('laser', { line: 'row', index: 3 });
    expect(e).not.toBeNull();
    expect(s.moves).toBe(0);
    expect(s.won).toBe(true);
    expect(win).toHaveBeenCalledWith({ score: 10, movesLeft: 20, stars: 3 });
  });

  it('Bomb-destroyed asteroids count for the goal', () => {
    const lv = level(
      { goals: [{ type: 'asteroids' }], startPowerUps: ['bomb'] },
      { 0: 'A.......', 7: '.......A' },
    );
    const s = new GameSession(lv, null);
    const progress = vi.fn();
    s.on('goalProgress', progress);
    s.usePowerUp('bomb', { cell: [0, 0] });
    expect(s.goals).toEqual([{ type: 'asteroids', target: 2, current: 1, done: false }]);
    expect(progress).toHaveBeenCalledOnce();
    expect(s.won).toBe(false);
  });

  it('Laser-collected crystals and broken ice count too', () => {
    const lv = level(
      { goals: [{ type: 'crystals' }, { type: 'ice' }], startPowerUps: ['laser', 'laser'] },
      { 2: 'C.I.....', 6: '.C......' },
    );
    const s = new GameSession(lv, null);
    s.usePowerUp('laser', { line: 'row', index: 2 });
    expect(s.goals!.map((g) => g.current)).toEqual([1, 1]);
    s.usePowerUp('laser', { line: 'col', index: 1 });
    expect(s.won).toBe(true);
  });

  it('start power-ups are used first and work without a saved inventory', () => {
    const s = new GameSession(
      level({ startPowerUps: ['laser'] }, { 1: '#.......', 2: '#.......' }),
      inv({ laser: 1 }),
    );
    expect(s.powerUpCount('laser')).toBe(2);
    s.usePowerUp('laser', { line: 'row', index: 1 });
    expect(s.levelPowerUps.laser).toBe(0);
    expect(s.inventory!.laser).toBe(1);
    s.usePowerUp('laser', { line: 'row', index: 2 });
    expect(s.inventory!.laser).toBe(0);
    expect(s.powerUpCount('laser')).toBe(0);
  });

  it('start power-ups are never written back to the save', () => {
    const save = defaultSave('uk'); // reroll 1, rotate 1
    const s = new GameSession(level({ startPowerUps: ['bomb', 'reroll'] }), save.inventory);
    expect(s.powerUpCount('bomb')).toBe(1);
    expect(s.powerUpCount('reroll')).toBe(2);
    expect(s.inventory).toEqual(save.inventory);
    s.usePowerUp('reroll');
    storeSessionInventory(save, s.inventory);
    expect(save.inventory).toEqual({ bomb: 0, laser: 0, reroll: 1, rotate: 1 });
  });

  it('nothing can be used after the level is won', () => {
    const lv = level(
      { goals: [{ type: 'lines', target: 1 }], startPowerUps: ['laser', 'bomb'] },
      { 3: '##......' },
    );
    const s = new GameSession(lv, null);
    s.usePowerUp('laser', { line: 'row', index: 3 });
    expect(s.canUsePowerUp('bomb', { cell: [3, 3] })).toBe(false);
    expect(s.hasPowerUps()).toBe(false);
    expect(s.checkGameOver()).toBe(true);
  });
});
