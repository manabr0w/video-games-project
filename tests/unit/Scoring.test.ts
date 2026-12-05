import { describe, expect, it } from 'vitest';
import {
  lineBase,
  streakMultiplier,
  Streak,
  scoreMove,
  PERFECT_CLEAR_BONUS,
} from '../../src/core/Scoring';

describe('Scoring (GDD 7)', () => {
  it('base(L) for L = 0…6', () => {
    expect(lineBase(0)).toBe(0);
    expect(lineBase(1)).toBe(10);
    expect(lineBase(2)).toBe(30);
    expect(lineBase(3)).toBe(60);
    expect(lineBase(4)).toBe(100);
    expect(lineBase(5)).toBe(150);
    expect(lineBase(6)).toBe(200);
  });

  it('streak multiplier m = min(1 + 0.25(s-1), 3)', () => {
    expect(streakMultiplier(0)).toBe(1);
    expect(streakMultiplier(1)).toBe(1);
    expect(streakMultiplier(2)).toBe(1.25);
    expect(streakMultiplier(3)).toBe(1.5);
    expect(streakMultiplier(9)).toBe(3);
    expect(streakMultiplier(10)).toBe(3);
    expect(streakMultiplier(50)).toBe(3);
  });

  it('a clearing move increments s and resets misses', () => {
    const s = new Streak();
    s.register(1);
    expect(s.value).toBe(1);
    s.register(0);
    s.register(0);
    expect(s.misses).toBe(2);
    expect(s.value).toBe(1);
    s.register(2);
    expect(s.value).toBe(2);
    expect(s.misses).toBe(0);
  });

  it('the streak breaks after 3 moves in a row without a clear', () => {
    const s = new Streak();
    s.register(1);
    s.register(1);
    s.register(0);
    s.register(0);
    expect(s.value).toBe(2);
    s.register(0);
    expect(s.value).toBe(0);
    s.register(1);
    expect(s.value).toBe(1);
  });

  it('reset() clears the streak', () => {
    const s = new Streak();
    s.register(1);
    s.register(0);
    s.reset();
    expect(s.value).toBe(0);
    expect(s.misses).toBe(0);
  });

  it('GDD example: 3rd move of a streak clears 2 lines with a 4-cell piece = 49', () => {
    const r = scoreMove({ cellsPlaced: 4, lines: 2, streak: 3, perfectClear: false });
    expect(r.placement).toBe(4);
    expect(r.multiplier).toBe(1.5);
    expect(r.linePoints).toBe(45);
    expect(r.total).toBe(49);
  });

  it('Perfect Clear adds +300 without the multiplier', () => {
    expect(PERFECT_CLEAR_BONUS).toBe(300);
    const r = scoreMove({ cellsPlaced: 4, lines: 2, streak: 3, perfectClear: true });
    expect(r.perfectBonus).toBe(300);
    expect(r.total).toBe(349);
  });

  it('line points are floored', () => {
    // base(1)=10, s=2 → 12.5 → 12
    const r = scoreMove({ cellsPlaced: 1, lines: 1, streak: 2, perfectClear: false });
    expect(r.linePoints).toBe(12);
  });

  it('a move without lines only scores placement', () => {
    const r = scoreMove({ cellsPlaced: 5, lines: 0, streak: 4, perfectClear: false });
    expect(r.total).toBe(5);
    expect(r.linePoints).toBe(0);
  });
});
