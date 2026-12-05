import { describe, expect, it } from 'vitest';
import {
  ShapeGenerator,
  TIER_WEIGHTS,
  difficultyForScore,
  MAX_ATTEMPTS,
} from '../../src/core/ShapeGenerator';
import { Rng } from '../../src/core/Rng';
import { Board } from '../../src/core/Board';
import { FAMILIES_BY_TIER, sizeTier } from '../../src/core/Shapes';

const fullBoardExcept = (holes: Array<[number, number]>) => {
  const m = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 1));
  for (const [r, c] of holes) m[r]![c] = 0;
  const b = new Board();
  b.fromMatrix(m);
  return b;
};

describe('ShapeGenerator (GDD 6.4)', () => {
  it('weights match the GDD table', () => {
    expect(TIER_WEIGHTS.easy).toEqual({ small: 45, medium: 40, large: 15 });
    expect(TIER_WEIGHTS.normal).toEqual({ small: 30, medium: 45, large: 25 });
    expect(TIER_WEIGHTS.hard).toEqual({ small: 20, medium: 45, large: 35 });
  });

  it('endless difficulty thresholds: 0-799 easy, 800-1999 normal, 2000+ hard', () => {
    expect(difficultyForScore(0)).toBe('easy');
    expect(difficultyForScore(799)).toBe('easy');
    expect(difficultyForScore(800)).toBe('normal');
    expect(difficultyForScore(1999)).toBe('normal');
    expect(difficultyForScore(2000)).toBe('hard');
    expect(difficultyForScore(99999)).toBe('hard');
  });

  it('the same seed gives the same sequence', () => {
    const a = new ShapeGenerator(new Rng(2026));
    const b = new ShapeGenerator(new Rng(2026));
    const board = new Board();
    for (let i = 0; i < 20; i++) {
      expect(a.generateSet(board, 'normal').map((s) => s.id)).toEqual(
        b.generateSet(board, 'normal').map((s) => s.id),
      );
    }
  });

  it('different seeds give different sequences', () => {
    const a = new ShapeGenerator(new Rng(1));
    const b = new ShapeGenerator(new Rng(2));
    const board = new Board();
    const seqA = Array.from({ length: 10 }, () => a.generateSet(board, 'easy').map((s) => s.id));
    const seqB = Array.from({ length: 10 }, () => b.generateSet(board, 'easy').map((s) => s.id));
    expect(seqA).not.toEqual(seqB);
  });

  it('always generates 3 shapes', () => {
    const g = new ShapeGenerator(new Rng(5));
    expect(g.generateSet(new Board(), 'hard')).toHaveLength(3);
  });

  it.each(['easy', 'normal', 'hard'] as const)(
    'tier distribution ≈ weights on 10 000 samples (%s)',
    (difficulty) => {
      const g = new ShapeGenerator(new Rng(424242));
      const counts = { small: 0, medium: 0, large: 0 };
      const N = 10_000;
      for (let i = 0; i < N; i++) counts[sizeTier(g.nextShape(difficulty))]++;
      for (const tier of ['small', 'medium', 'large'] as const) {
        expect(Math.abs(counts[tier] / N - TIER_WEIGHTS[difficulty][tier] / 100)).toBeLessThan(
          0.02,
        );
      }
    },
  );

  it('families inside a tier are equiprobable', () => {
    const g = new ShapeGenerator(new Rng(77));
    const counts = new Map<string, number>();
    let medium = 0;
    for (let i = 0; i < 20_000; i++) {
      const s = g.nextShape('normal');
      if (sizeTier(s) !== 'medium') continue;
      medium++;
      counts.set(s.family, (counts.get(s.family) ?? 0) + 1);
    }
    const fams = FAMILIES_BY_TIER.medium;
    for (const f of fams) {
      expect(Math.abs((counts.get(f.family) ?? 0) / medium - 1 / fams.length)).toBeLessThan(0.03);
    }
  });

  it('fairness: at least one shape fits when any shape can fit', () => {
    const g = new ShapeGenerator(new Rng(9));
    // Only a 1x2 horizontal gap exists: most random sets will not fit.
    const board = fullBoardExcept([
      [4, 4],
      [4, 5],
    ]);
    for (let i = 0; i < 50; i++) {
      const set = g.generateSet(board, 'hard');
      expect(set.some((s) => board.fitsAnywhere(s))).toBe(true);
    }
  });

  it('fairness fallback replaces the first shape with the smallest fitting one', () => {
    // A stub RNG that always rolls the last option → always a large shape, never 1x1.
    const stub = {
      next: () => 0.999,
      int: (n: number) => n - 1,
      pick: <T>(a: readonly T[]) => a[a.length - 1] as T,
    } as unknown as Rng;
    const g = new ShapeGenerator(stub);
    const board = fullBoardExcept([[0, 0]]); // only 1x1 fits
    const set = g.generateSet(board, 'hard');
    expect(set[0]?.id).toBe('dot_0');
    expect(g.lastInfo.fallback).toBe(true);
    expect(g.lastInfo.attempts).toBe(MAX_ATTEMPTS);
  });

  it('a set that already fits is returned on the first attempt', () => {
    const g = new ShapeGenerator(new Rng(1));
    g.generateSet(new Board(), 'easy');
    expect(g.lastInfo).toEqual({ attempts: 1, fallback: false });
  });

  it('a full board yields a set where nothing fits (player loses)', () => {
    const g = new ShapeGenerator(new Rng(3));
    const board = fullBoardExcept([]);
    const set = g.generateSet(board, 'easy');
    expect(set).toHaveLength(3);
    expect(set.some((s) => board.fitsAnywhere(s))).toBe(false);
    expect(g.lastInfo.fallback).toBe(false);
  });
});
