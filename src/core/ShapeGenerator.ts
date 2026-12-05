import type { Board } from './Board';
import type { Rng } from './Rng';
import { FAMILIES_BY_TIER, SHAPES, getShape } from './Shapes';
import type { Difficulty, Shape, SizeTier } from './types';

/** Category weights in percent (GDD §6.4). */
export const TIER_WEIGHTS: Readonly<Record<Difficulty, Readonly<Record<SizeTier, number>>>> = {
  easy: { small: 45, medium: 40, large: 15 },
  normal: { small: 30, medium: 45, large: 25 },
  hard: { small: 20, medium: 45, large: 35 },
};

/** Endless-mode score thresholds (GDD §6.4, §10.4). */
export const NORMAL_FROM_SCORE = 800;
export const HARD_FROM_SCORE = 2000;

/** Maximum number of set generations before the fallback kicks in (GDD §6.4). */
export const MAX_ATTEMPTS = 20;

export const SET_SIZE = 3;

export function difficultyForScore(score: number): Difficulty {
  if (score >= HARD_FROM_SCORE) return 'hard';
  if (score >= NORMAL_FROM_SCORE) return 'normal';
  return 'easy';
}

/** Shapes sorted by cell count (stable: catalog order within the same size). */
const BY_SIZE: ReadonlyArray<Shape> = [...SHAPES].sort((a, b) => a.cells.length - b.cells.length);

export interface GenerationInfo {
  attempts: number;
  fallback: boolean;
}

export class ShapeGenerator {
  lastInfo: GenerationInfo = { attempts: 0, fallback: false };

  constructor(private readonly rng: Rng) {}

  /** Category by weight → family uniformly within the category → orientation uniformly. */
  nextShape(difficulty: Difficulty): Shape {
    const w = TIER_WEIGHTS[difficulty];
    const roll = this.rng.next() * (w.small + w.medium + w.large);
    const tier: SizeTier =
      roll < w.small ? 'small' : roll < w.small + w.medium ? 'medium' : 'large';
    const fam = this.rng.pick(FAMILIES_BY_TIER[tier]);
    return getShape(`${fam.family}_${this.rng.int(fam.variants)}`);
  }

  /**
   * Generates a set of 3 shapes with the fairness guarantee: if none of them fits,
   * the set is regenerated (up to MAX_ATTEMPTS sets in total); after that the first
   * shape is replaced by the smallest shape that fits. If not even 1x1 fits, the
   * last set is returned unchanged and the player loses.
   */
  generateSet(board: Board, difficulty: Difficulty): Shape[] {
    let set: Shape[] = [];
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      set = Array.from({ length: SET_SIZE }, () => this.nextShape(difficulty));
      if (set.some((s) => board.fitsAnywhere(s))) {
        this.lastInfo = { attempts: attempt, fallback: false };
        return set;
      }
    }
    const smallest = BY_SIZE.find((s) => board.fitsAnywhere(s));
    if (smallest) {
      set[0] = smallest;
      this.lastInfo = { attempts: MAX_ATTEMPTS, fallback: true };
    } else {
      this.lastInfo = { attempts: MAX_ATTEMPTS, fallback: false };
    }
    return set;
  }
}
