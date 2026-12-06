import { describe, expect, it, vi } from 'vitest';
import { GameSession, type EnergyReward, type LosePayload } from '../../src/core/GameSession';
import type { Inventory, PowerUpType } from '../../src/core/types';

const emptyMatrix = () => Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 0));
const fullMatrix = () => Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 1));
/** Only isolated single cells are free; no line is full. */
const checker = () =>
  Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => ((r + c) % 2 ? 1 : 0)));

const inv = (p: Partial<Inventory> = {}): Inventory => ({
  bomb: 0,
  laser: 0,
  reroll: 0,
  rotate: 0,
  ...p,
});

/** Board with row `row` filled except the last cell, plus one block that prevents Perfect Clear. */
const almostFullRow = (row: number) => {
  const m = emptyMatrix();
  for (let c = 0; c < 7; c++) m[row]![c] = 1;
  m[row === 7 ? 0 : 7]![3] = 1;
  return m;
};

describe('GameSession — inventory and power-ups (GDD §9)', () => {
  it('power-ups are off with a null inventory', () => {
    const s = new GameSession(null, null, 1);
    expect(s.inventory).toBeNull();
    expect(s.hasPowerUps()).toBe(false);
    expect(s.canUsePowerUp('reroll')).toBe(false);
    expect(s.usePowerUp('reroll')).toBeNull();
    expect(s.energy).toBe(0);
  });

  it('keeps a copy of the inventory passed to the constructor', () => {
    const given = inv({ reroll: 2 });
    const s = new GameSession(null, given, 1);
    s.usePowerUp('reroll');
    expect(s.inventory).toEqual(inv({ reroll: 1 }));
    expect(given.reroll).toBe(2);
    // The getter returns a copy as well.
    s.inventory!.reroll = 99;
    expect(s.inventory!.reroll).toBe(1);
  });

  it('a power-up with count 0 cannot be used', () => {
    const s = new GameSession(null, inv(), 1);
    expect(s.canUsePowerUp('reroll')).toBe(false);
    expect(s.usePowerUp('reroll')).toBeNull();
  });

  it('an unknown power-up type is rejected', () => {
    const s = new GameSession(null, { ...inv(), nuke: 1 } as unknown as Inventory, 1);
    expect(s.canUsePowerUp('nuke' as PowerUpType)).toBe(false);
  });

  it('bomb: clears the zone, +2 per cell, spends one, no move, streak unchanged', () => {
    const s = new GameSession(null, inv({ bomb: 2 }), 1);
    const m = almostFullRow(0);
    s.setBoard(m);
    s.setTray(['dot_0', 'dot_0', 'i3_0']);
    s.place(0, 0, 7); // clearing move: streak 1, score 1 + 10
    const score = s.score;
    s.setBoard(fullMatrix());
    const used = vi.fn();
    s.on('powerUpUsed', used);
    const e = s.usePowerUp('bomb', { cell: [4, 4] })!;
    expect(e.type).toBe('bomb');
    expect(e.points).toBe(18);
    expect(e.destroyed.blocks).toBe(9);
    expect(e.cells).toHaveLength(9);
    expect(s.score).toBe(score + 18);
    expect(s.moves).toBe(1);
    expect(s.streak).toBe(1);
    expect(s.energy).toBe(1);
    expect(s.inventory!.bomb).toBe(1);
    expect(used).toHaveBeenCalledWith(e);
  });

  it('laser: clears the line, +10, reports the line, no energy, no perfect clear', () => {
    const s = new GameSession(null, inv({ laser: 1 }), 1);
    const m = emptyMatrix();
    for (let c = 0; c < 8; c++) m[2]![c] = 1;
    s.setBoard(m);
    const cleared = vi.fn();
    s.on('linesCleared', cleared);
    const e = s.usePowerUp('laser', { line: 'row', index: 2 })!;
    expect(e.points).toBe(10);
    expect(e.line).toEqual({ line: 'row', index: 2 });
    expect(s.board.isEmpty()).toBe(true);
    expect(s.score).toBe(10);
    expect(s.energy).toBe(0); // GDD §9: lines cleared by power-ups give no energy
    expect(s.streak).toBe(0);
    expect(s.moves).toBe(0);
    expect(cleared).not.toHaveBeenCalled();
  });

  it('rotate: next orientation of the chosen piece', () => {
    const s = new GameSession(null, inv({ rotate: 1 }), 1);
    s.setTray(['i2_0', 'dot_0', 'l_3']);
    const e = s.usePowerUp('rotate', { trayIndex: 0 })!;
    expect(e.trayIndex).toBe(0);
    expect(s.tray[0]!.id).toBe('i2_1');
    expect(e.tray.map((p) => p?.id)).toEqual(['i2_1', 'dot_0', 'l_3']);
    expect(s.inventory!.rotate).toBe(0);
  });

  it('rotate wraps around to the first orientation', () => {
    const s = new GameSession(null, inv({ rotate: 1 }), 1);
    s.setTray(['dot_0', 'dot_0', 'l_3']);
    s.usePowerUp('rotate', { trayIndex: 2 });
    expect(s.tray[2]!.id).toBe('l_0');
  });

  it('rotate on 1x1, 2x2, 3x3 or an empty slot spends nothing', () => {
    const s = new GameSession(null, inv({ rotate: 1 }), 1);
    s.setTray(['dot_0', 'o2_0', null]);
    expect(s.usePowerUp('rotate', { trayIndex: 0 })).toBeNull();
    expect(s.usePowerUp('rotate', { trayIndex: 1 })).toBeNull();
    expect(s.usePowerUp('rotate', { trayIndex: 2 })).toBeNull();
    expect(s.usePowerUp('rotate', { trayIndex: 7 })).toBeNull();
    s.setTray(['o3_0', 'dot_0', 'dot_0']);
    expect(s.usePowerUp('rotate', { trayIndex: 0 })).toBeNull();
    expect(s.inventory!.rotate).toBe(1);
    expect(s.tray[0]!.id).toBe('o3_0');
  });

  it('reroll: replaces the whole tray with 3 new pieces, at least one fits', () => {
    const s = new GameSession(null, inv({ reroll: 1 }), 3);
    s.setTray(['o3_0', null, null]);
    const refilled = vi.fn();
    s.on('trayRefilled', refilled);
    const e = s.usePowerUp('reroll')!;
    expect(e.tray.every((p) => p !== null)).toBe(true);
    expect(s.tray.some((p) => p && s.board.fitsAnywhere(p))).toBe(true);
    expect(refilled).toHaveBeenCalledOnce();
    expect(s.inventory!.reroll).toBe(0);
  });

  it('invalid targets spend nothing and change nothing', () => {
    const s = new GameSession(null, inv({ bomb: 1, laser: 1, rotate: 1 }), 1);
    const m = emptyMatrix();
    m[0]![0] = 1;
    s.setBoard(m);
    s.setTray(['i2_0', 'dot_0', 'dot_0']);
    expect(s.usePowerUp('bomb', { cell: [6, 6] })).toBeNull(); // nothing in the zone
    expect(s.usePowerUp('bomb', { cell: [9, 0] })).toBeNull(); // off the board
    expect(s.usePowerUp('bomb')).toBeNull(); // no target
    expect(s.usePowerUp('bomb', { line: 'row', index: 0 })).toBeNull(); // wrong target kind
    expect(s.usePowerUp('laser', { line: 'row', index: 4 })).toBeNull(); // empty line
    expect(s.usePowerUp('laser', { line: 'col', index: 8 })).toBeNull();
    expect(s.usePowerUp('laser', { cell: [0, 0] })).toBeNull();
    expect(s.usePowerUp('laser')).toBeNull();
    expect(s.usePowerUp('rotate')).toBeNull();
    expect(s.usePowerUp('rotate', { cell: [0, 0] })).toBeNull();
    expect(s.inventory).toEqual(inv({ bomb: 1, laser: 1, rotate: 1 }));
    expect(s.board.filledCount()).toBe(1);
    expect(s.score).toBe(0);
  });

  it('nothing can be used after the game is over', () => {
    const s = new GameSession(null, inv({ reroll: 1 }), 1);
    s.surrender();
    expect(s.canUsePowerUp('reroll')).toBe(false);
    expect(s.usePowerUp('reroll')).toBeNull();
    expect(s.hasPowerUps()).toBe(false);
  });
});

describe('GameSession — energy (GDD §9)', () => {
  it('lines cleared by placing a piece fill the meter', () => {
    const s = new GameSession(null, inv(), 1);
    s.setBoard(almostFullRow(0));
    s.setTray(['dot_0', 'dot_0', 'dot_0']);
    s.place(0, 0, 7);
    expect(s.energy).toBe(1);
  });

  it('no energy when power-ups are off', () => {
    const s = new GameSession(null, null, 1);
    s.setBoard(almostFullRow(0));
    s.setTray(['dot_0', 'dot_0', 'dot_0']);
    s.place(0, 0, 7);
    expect(s.energy).toBe(0);
  });

  /** Clears `n` lines with n single-cell moves; refills the tray as needed. */
  const clearLines = (s: GameSession, n: number) => {
    for (let i = 0; i < n; i++) {
      s.setBoard(almostFullRow(0));
      s.setTray(['dot_0', 'dot_0', 'dot_0']);
      s.place(0, 0, 7);
    }
  };

  it('a full meter grants a power-up into the inventory and resets', () => {
    const s = new GameSession(null, inv(), 1);
    const full = vi.fn();
    s.on('energyFull', full);
    clearLines(s, 7);
    expect(full).not.toHaveBeenCalled();
    clearLines(s, 1);
    expect(full).toHaveBeenCalledOnce();
    const reward = full.mock.calls[0]![0] as EnergyReward;
    expect(reward.converted).toBe(false);
    expect(reward.energy).toBe(0);
    expect(s.energy).toBe(0);
    expect(s.inventory![reward.type]).toBe(1);
  });

  it('carries the overflow when a move clears several lines', () => {
    const s = new GameSession(null, inv(), 1);
    clearLines(s, 7);
    // Rows 0 and 1 both missing column 7: an i2 (vertical) clears 2 lines.
    const m = emptyMatrix();
    for (let c = 0; c < 7; c++) m[0]![c] = m[1]![c] = 1;
    m[5]![3] = 1;
    s.setBoard(m);
    s.setTray(['i2_1', 'dot_0', 'dot_0']);
    expect(s.tray[0]!.cells).toEqual([
      [0, 0],
      [1, 0],
    ]);
    s.place(0, 0, 7);
    expect(s.energy).toBe(1);
    expect(Object.values(s.inventory!).reduce((a, b) => a + b, 0)).toBe(1);
  });

  it('over the cap the reward is converted (converted: true), inventory stays at 3', () => {
    const s = new GameSession(null, inv({ bomb: 3, laser: 3, reroll: 3, rotate: 3 }), 1);
    const full = vi.fn();
    s.on('energyFull', full);
    clearLines(s, 8);
    expect(full).toHaveBeenCalledOnce();
    expect((full.mock.calls[0]![0] as EnergyReward).converted).toBe(true);
    expect(s.inventory).toEqual(inv({ bomb: 3, laser: 3, reroll: 3, rotate: 3 }));
  });

  it('the energy reward comes from its own seeded stream', () => {
    const rewards = (seed: number) => {
      const s = new GameSession(null, inv(), seed);
      const got: PowerUpType[] = [];
      s.on('energyFull', (p) => got.push((p as EnergyReward).type));
      clearLines(s, 8 * 6);
      return got;
    };
    expect(rewards(11)).toEqual(rewards(11));
    expect(rewards(11)).toHaveLength(6);
  });
});

describe('GameSession — stuck state and surrender (GDD §6.5 step 9)', () => {
  /** After this move only isolated cells are free and the tray holds i2 + o2 (nothing fits). */
  const stuckMove = (s: GameSession) => {
    s.setBoard(checker());
    s.setTray(['dot_0', 'i2_0', 'o2_0']);
    s.place(0, 0, 0);
  };

  it('nothing fits + power-ups → stuck, not game over', () => {
    const s = new GameSession(null, inv({ bomb: 1 }), 1);
    const stuck = vi.fn();
    const lose = vi.fn();
    s.on('stuck', stuck);
    s.on('lose', lose);
    stuckMove(s);
    expect(s.stuck).toBe(true);
    expect(s.gameOver).toBe(false);
    expect(stuck).toHaveBeenCalledOnce();
    expect(lose).not.toHaveBeenCalled();
  });

  it('nothing fits + no power-ups → game over with reason noSpace', () => {
    const s = new GameSession(null, inv(), 1);
    const lose = vi.fn();
    s.on('lose', lose);
    stuckMove(s);
    expect(s.gameOver).toBe(true);
    expect(s.stuck).toBe(false);
    expect(lose).toHaveBeenCalledWith({ score: s.score, reason: 'noSpace' } satisfies LosePayload);
  });

  it('a power-up that frees space ends the stuck state', () => {
    const s = new GameSession(null, inv({ bomb: 1 }), 1);
    stuckMove(s);
    s.usePowerUp('bomb', { cell: [3, 3] });
    expect(s.stuck).toBe(false);
    expect(s.gameOver).toBe(false);
    expect(s.canPlace(2, 3, 3)).toBe(true); // o2 fits in the cleared zone
  });

  it('stuck → last power-up without freeing space → lose', () => {
    // i2 and o2 never fit on the checkerboard; rotating i2 keeps it a domino.
    const s = new GameSession(null, inv({ rotate: 1 }), 1);
    const lose = vi.fn();
    s.on('lose', lose);
    stuckMove(s);
    expect(s.stuck).toBe(true);
    s.usePowerUp('rotate', { trayIndex: 1 });
    expect(s.tray[1]!.id).toBe('i2_1');
    expect(s.gameOver).toBe(true);
    expect(lose).toHaveBeenCalledWith({ score: s.score, reason: 'noSpace' });
  });

  it('stays stuck (without a second event) while power-ups remain', () => {
    const s = new GameSession(null, inv({ rotate: 2 }), 1);
    const stuck = vi.fn();
    s.on('stuck', stuck);
    stuckMove(s);
    s.usePowerUp('rotate', { trayIndex: 1 });
    expect(s.stuck).toBe(true);
    expect(s.gameOver).toBe(false);
    expect(stuck).toHaveBeenCalledOnce();
  });

  it('power-ups that cannot be used do not count: only rotate + single-orientation pieces → lose', () => {
    const s = new GameSession(null, inv({ rotate: 3 }), 1);
    s.setBoard(checker());
    s.setTray(['dot_0', 'o2_0', 'o3_0']);
    s.place(0, 0, 0);
    expect(s.hasPowerUps()).toBe(false);
    expect(s.gameOver).toBe(true);
  });

  it('bomb or laser counts only when the board has something to hit', () => {
    const s = new GameSession(null, inv({ bomb: 1, laser: 1 }), 1);
    expect(s.hasPowerUps()).toBe(false); // empty board
    const m = emptyMatrix();
    m[7]![7] = 1;
    s.setBoard(m);
    expect(s.hasPowerUps()).toBe(true);
  });

  it('checkGameOver() alone: full board with a reroll → stuck', () => {
    const s = new GameSession(null, inv({ reroll: 1 }), 1);
    s.setBoard(fullMatrix());
    expect(s.checkGameOver()).toBe(false);
    expect(s.stuck).toBe(true);
    // reroll cannot free space on a full board: it was the last power-up → lose
    s.usePowerUp('reroll');
    expect(s.gameOver).toBe(true);
  });

  it('surrender() ends the run with reason surrender, once', () => {
    const s = new GameSession(null, inv({ bomb: 1 }), 1);
    stuckMove(s);
    const lose = vi.fn();
    s.on('lose', lose);
    expect(s.surrender()).toBe(true);
    expect(s.gameOver).toBe(true);
    expect(s.stuck).toBe(false);
    expect(lose).toHaveBeenCalledWith({ score: s.score, reason: 'surrender' });
    expect(s.surrender()).toBe(false);
    expect(lose).toHaveBeenCalledOnce();
  });
});

describe('GameSession — seed determinism with power-ups', () => {
  /** Plays a fixed script: always the first fitting piece at the first fitting cell. */
  const play = (inventory: Inventory | null, seed: number, moves = 60) => {
    const s = new GameSession(null, inventory, seed);
    const trays: string[][] = [s.tray.map((p) => p?.id ?? '-')];
    s.on('trayRefilled', () => trays.push(s.tray.map((p) => p?.id ?? '-')));
    for (let i = 0; i < moves && !s.gameOver && !s.stuck; i++) {
      let done = false;
      for (let t = 0; t < 3 && !done; t++)
        for (let r = 0; r < 8 && !done; r++)
          for (let c = 0; c < 8 && !done; c++) done = s.place(t, r, c).placed;
    }
    return { trays, score: s.score, energy: s.energy, inventory: s.inventory };
  };

  it('the same seed gives the same pieces with and without an inventory', () => {
    const off = play(null, 4242);
    const on = play(inv(), 4242);
    expect(on.trays).toEqual(off.trays);
    expect(on.score).toBe(off.score);
    expect(off.trays.length).toBeGreaterThan(3);
  });

  it('the same seed gives the same run, energy and rewards with an inventory', () => {
    expect(play(inv({ reroll: 1 }), 99)).toEqual(play(inv({ reroll: 1 }), 99));
  });

  it('a reroll draws from the piece stream deterministically', () => {
    const run = () => {
      const s = new GameSession(null, inv({ reroll: 2 }), 5);
      s.usePowerUp('reroll');
      s.usePowerUp('reroll');
      return s.tray.map((p) => p!.id);
    };
    expect(run()).toEqual(run());
  });
});
