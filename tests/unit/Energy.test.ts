import { describe, expect, it } from 'vitest';
import { Energy, ENERGY_REWARD_WEIGHTS, ENERGY_SEGMENTS } from '../../src/core/Energy';
import { Rng } from '../../src/core/Rng';
import type { PowerUpType } from '../../src/core/types';

/** An Rng stub that returns the given values in order. */
const fixedRng = (...values: number[]): Rng => {
  let i = 0;
  return { next: () => values[i++ % values.length]! } as unknown as Rng;
};

describe('Energy (GDD §9)', () => {
  it('has 8 segments and starts empty', () => {
    expect(ENERGY_SEGMENTS).toBe(8);
    expect(new Energy(new Rng(1)).value).toBe(0);
  });

  it('adds one segment per line and grants nothing below 8', () => {
    const e = new Energy(new Rng(1));
    expect(e.add(3)).toEqual([]);
    expect(e.add(4)).toEqual([]);
    expect(e.value).toBe(7);
  });

  it('ignores zero or negative line counts', () => {
    const e = new Energy(new Rng(1));
    expect(e.add(0)).toEqual([]);
    expect(e.add(-2)).toEqual([]);
    expect(e.value).toBe(0);
  });

  it('grants one power-up when full and carries the overflow', () => {
    const e = new Energy(fixedRng(0));
    e.add(6);
    expect(e.add(4)).toEqual(['reroll']);
    expect(e.value).toBe(2);
  });

  it('exactly 8 lines resets the meter to 0', () => {
    const e = new Energy(fixedRng(0));
    expect(e.add(8)).toHaveLength(1);
    expect(e.value).toBe(0);
  });

  it('grants one power-up per 8 lines when more are added at once', () => {
    const e = new Energy(fixedRng(0));
    expect(e.add(17)).toHaveLength(2);
    expect(e.value).toBe(1);
  });

  it('weights: reroll 35%, rotate 30%, laser 20%, bomb 15%', () => {
    expect(Object.fromEntries(ENERGY_REWARD_WEIGHTS)).toEqual({
      reroll: 35,
      rotate: 30,
      laser: 20,
      bomb: 15,
    });
    // Bucket edges: [0,35) reroll, [35,65) rotate, [65,85) laser, [85,100) bomb.
    const roll = (v: number) => new Energy(fixedRng(v)).rollReward();
    expect(roll(0)).toBe('reroll');
    expect(roll(0.3499)).toBe('reroll');
    expect(roll(0.35)).toBe('rotate');
    expect(roll(0.6499)).toBe('rotate');
    expect(roll(0.65)).toBe('laser');
    expect(roll(0.8499)).toBe('laser');
    expect(roll(0.85)).toBe('bomb');
    expect(roll(0.9999)).toBe('bomb');
  });

  it('distribution over 10 000 rolls matches the weights (±2%)', () => {
    const e = new Energy(new Rng(2024));
    const counts: Record<PowerUpType, number> = { reroll: 0, rotate: 0, laser: 0, bomb: 0 };
    const n = 10_000;
    for (let i = 0; i < n; i++) counts[e.rollReward()]++;
    for (const [type, weight] of ENERGY_REWARD_WEIGHTS) {
      expect(Math.abs((counts[type] / n) * 100 - weight)).toBeLessThan(2);
    }
  });

  it('the same seed gives the same rewards', () => {
    const a = new Energy(new Rng(7));
    const b = new Energy(new Rng(7));
    const seq = (e: Energy) => Array.from({ length: 20 }, () => e.add(8)[0]);
    expect(seq(a)).toEqual(seq(b));
  });
});
