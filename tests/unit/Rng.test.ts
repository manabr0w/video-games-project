import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/Rng';

describe('Rng (mulberry32)', () => {
  it('produces the same sequence for the same seed', () => {
    const a = new Rng(12345);
    const b = new Rng(12345);
    const seqA = Array.from({ length: 50 }, () => a.next());
    const seqB = Array.from({ length: 50 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('produces different sequences for different seeds', () => {
    const a = new Rng(1);
    const b = new Rng(2);
    expect(a.next()).not.toEqual(b.next());
  });

  it('matches the reference mulberry32 output', () => {
    // Reference values computed with the canonical mulberry32 implementation for seed 1.
    const r = new Rng(1);
    expect(r.next()).toBeCloseTo(0.6270739405881613, 12);
    expect(r.next()).toBeCloseTo(0.002735721180215478, 12);
  });

  it('returns floats in [0, 1)', () => {
    const r = new Rng(99);
    for (let i = 0; i < 10_000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('int(n) returns integers in [0, n)', () => {
    const r = new Rng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) {
      const v = r.int(5);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(5);
      seen.add(v);
    }
    expect(seen.size).toBe(5);
  });

  it('pick() returns an element of the array', () => {
    const r = new Rng(3);
    const arr = ['a', 'b', 'c'];
    for (let i = 0; i < 100; i++) expect(arr).toContain(r.pick(arr));
    expect(() => r.pick([])).toThrow();
  });

  it('randomSeed() returns a uint32', () => {
    const s = Rng.randomSeed();
    expect(Number.isInteger(s)).toBe(true);
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThan(2 ** 32);
  });

  it('deriveSeed() is deterministic, uint32 and differs per stream and seed', () => {
    const d = Rng.deriveSeed(42, 1);
    expect(Rng.deriveSeed(42, 1)).toBe(d);
    expect(Number.isInteger(d)).toBe(true);
    expect(d).toBeGreaterThanOrEqual(0);
    expect(d).toBeLessThan(2 ** 32);
    expect(Rng.deriveSeed(42, 2)).not.toBe(d);
    expect(Rng.deriveSeed(43, 1)).not.toBe(d);
    expect(d).not.toBe(42);
  });

  it('a derived stream does not repeat the parent stream', () => {
    const parent = new Rng(42);
    const child = new Rng(Rng.deriveSeed(42, 1));
    const a = Array.from({ length: 20 }, () => parent.next());
    const b = Array.from({ length: 20 }, () => child.next());
    expect(b.some((v) => a.includes(v))).toBe(false);
  });
});
