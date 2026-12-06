/**
 * Deterministic seeded PRNG (mulberry32), GDD §6.4.
 * The same seed always yields the same sequence.
 */
export class Rng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Returns a float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns an integer in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  /** Returns a uniformly chosen element. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Rng.pick: empty array');
    return items[this.int(items.length)] as T;
  }

  /**
   * Seed of an independent stream derived from `seed` (murmur3 fmix32 of seed and stream id).
   * Used so that extra random draws (e.g. energy rewards) never shift the piece sequence.
   */
  static deriveSeed(seed: number, stream: number): number {
    let h = (seed ^ Math.imul(stream, 0x9e3779b9)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
  }

  /** A fresh random uint32 seed (used by endless mode, where the seed is random). */
  static randomSeed(): number {
    return Math.floor(Math.random() * 4294967296) >>> 0;
  }
}
