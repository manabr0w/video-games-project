import { describe, expect, it } from 'vitest';
import { noDestroyed } from '../../src/core/CellRules';
import { Goals, starsForMovesLeft } from '../../src/core/Goals';
import type { Goal, LevelData } from '../../src/core/types';

const level = (goals: Goal[], board = Array(8).fill('........') as string[]): LevelData => ({
  id: 1,
  world: 1,
  titleKey: 't',
  seed: 1,
  difficulty: 'easy',
  goals,
  moves: 20,
  stars: [0, 5, 9],
  board,
  startPowerUps: [],
  tutorial: null,
  reward: null,
});

const input = (p: {
  score?: number;
  lines?: number;
  d?: Partial<ReturnType<typeof noDestroyed>>;
}) => ({
  score: p.score ?? 0,
  lines: p.lines ?? 0,
  destroyed: { ...noDestroyed(), ...p.d },
});

describe('Goals (GDD §10.1, §10.2)', () => {
  it('score goal follows the total score', () => {
    const g = new Goals(level([{ type: 'score', target: 100 }]));
    expect(g.update(input({ score: 40 }))).toBe(true);
    expect(g.states()).toEqual([{ type: 'score', target: 100, current: 40, done: false }]);
    g.update(input({ score: 130 }));
    expect(g.states()[0]).toMatchObject({ current: 100, done: true });
    expect(g.done).toBe(true);
  });

  it('lines goal adds the lines of each action', () => {
    const g = new Goals(level([{ type: 'lines', target: 3 }]));
    g.update(input({ lines: 2 }));
    expect(g.done).toBe(false);
    g.update(input({ lines: 1 }));
    expect(g.done).toBe(true);
  });

  it('object goals count destroyed asteroids, collected crystals and broken ice', () => {
    const board = ['AACII...', ...Array(7).fill('........')];
    const g = new Goals(
      level([{ type: 'asteroids' }, { type: 'crystals' }, { type: 'ice', target: 1 }], board),
    );
    expect(g.states().map((s) => s.target)).toEqual([2, 1, 1]);
    g.update(input({ d: { asteroids: 1, iceBroken: 1 } }));
    expect(g.states().map((s) => s.done)).toEqual([false, false, true]);
    g.update(input({ d: { asteroids: 1, crystals: 1 } }));
    expect(g.done).toBe(true);
  });

  it('all sub-goals must be done', () => {
    const g = new Goals(
      level([
        { type: 'score', target: 10 },
        { type: 'lines', target: 1 },
      ]),
    );
    g.update(input({ score: 50 }));
    expect(g.done).toBe(false);
    g.update(input({ score: 50, lines: 1 }));
    expect(g.done).toBe(true);
  });

  it('update() reports whether anything changed', () => {
    const g = new Goals(level([{ type: 'lines', target: 3 }]));
    expect(g.update(input({ score: 99, d: { blocks: 5 } }))).toBe(false);
    expect(g.update(input({ lines: 1 }))).toBe(true);
  });

  it('progress is capped at the target', () => {
    const g = new Goals(level([{ type: 'lines', target: 2 }]));
    g.update(input({ lines: 5 }));
    expect(g.states()[0]!.current).toBe(2);
  });
});

describe('starsForMovesLeft (GDD §10.1)', () => {
  it('counts the thresholds reached', () => {
    const t = [0, 8, 14] as const;
    expect([0, 7, 8, 13, 14, 30].map((m) => starsForMovesLeft(m, t))).toEqual([1, 1, 2, 2, 3, 3]);
    expect(starsForMovesLeft(-1, t)).toBe(0);
  });
});
