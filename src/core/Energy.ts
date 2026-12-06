// Energy meter (GDD §9 «Шкала енергії»).
import type { Rng } from './Rng';
import type { PowerUpType } from './types';

/** Number of segments in the meter. */
export const ENERGY_SEGMENTS = 8;

/** Reward chances in percent, in the order they are rolled. */
export const ENERGY_REWARD_WEIGHTS: ReadonlyArray<readonly [PowerUpType, number]> = [
  ['reroll', 35],
  ['rotate', 30],
  ['laser', 20],
  ['bomb', 15],
];

/** Stream id for `Rng.deriveSeed`: energy rewards never consume the piece generator's stream. */
export const ENERGY_RNG_STREAM = 1;

/**
 * Each line cleared by placing a piece adds 1 segment; lines cleared by power-ups add nothing
 * (the session simply never calls `add` for them). When the meter is full, a random power-up is
 * granted, the meter is reduced by ENERGY_SEGMENTS and the overflow is kept.
 */
export class Energy {
  private _value = 0;

  constructor(private readonly rng: Rng) {}

  /** Current number of filled segments, 0…ENERGY_SEGMENTS − 1. */
  get value(): number {
    return this._value;
  }

  /** Adds cleared lines; returns the power-ups granted (usually none, at most one per 8 lines). */
  add(lines: number): PowerUpType[] {
    if (lines <= 0) return [];
    this._value += lines;
    const rewards: PowerUpType[] = [];
    while (this._value >= ENERGY_SEGMENTS) {
      this._value -= ENERGY_SEGMENTS;
      rewards.push(this.rollReward());
    }
    return rewards;
  }

  /** Picks a power-up by ENERGY_REWARD_WEIGHTS. */
  rollReward(): PowerUpType {
    let roll = this.rng.next() * 100;
    for (const [type, weight] of ENERGY_REWARD_WEIGHTS) {
      if (roll < weight) return type;
      roll -= weight;
    }
    /* v8 ignore next */
    return ENERGY_REWARD_WEIGHTS[ENERGY_REWARD_WEIGHTS.length - 1]![0];
  }
}
