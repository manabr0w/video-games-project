// Points, combo and streak rules (GDD §7).

export const PERFECT_CLEAR_BONUS = 300;
/** Number of consecutive non-clearing moves that breaks a streak. */
export const MISS_LIMIT = 3;
export const MAX_MULTIPLIER = 3;

/** base(L): 1 → 10, 2 → 30, 3 → 60, 4 → 100, L > 4 → 100 + 50·(L − 4). */
export function lineBase(lines: number): number {
  if (lines <= 0) return 0;
  const table = [0, 10, 30, 60, 100];
  if (lines <= 4) return table[lines] as number;
  return 100 + 50 * (lines - 4);
}

/** m = min(1 + 0.25·(s − 1), 3); s ≤ 1 → 1. */
export function streakMultiplier(streak: number): number {
  if (streak <= 1) return 1;
  return Math.min(1 + 0.25 * (streak - 1), MAX_MULTIPLIER);
}

/** Streak counter: a clearing move increments s; 3 misses in a row reset s to 0. */
export class Streak {
  value = 0;
  misses = 0;

  register(linesCleared: number): void {
    if (linesCleared > 0) {
      this.value++;
      this.misses = 0;
      return;
    }
    this.misses++;
    if (this.misses >= MISS_LIMIT) {
      this.value = 0;
      this.misses = 0;
    }
  }

  reset(): void {
    this.value = 0;
    this.misses = 0;
  }
}

export interface MoveScoreInput {
  cellsPlaced: number;
  lines: number;
  /** Streak value after this move has been registered. */
  streak: number;
  perfectClear: boolean;
}

export interface MoveScore {
  placement: number;
  linePoints: number;
  perfectBonus: number;
  multiplier: number;
  total: number;
}

export function scoreMove(input: MoveScoreInput): MoveScore {
  const multiplier = input.lines > 0 ? streakMultiplier(input.streak) : 1;
  const linePoints = Math.floor(lineBase(input.lines) * multiplier);
  const perfectBonus = input.perfectClear ? PERFECT_CLEAR_BONUS : 0;
  const placement = input.cellsPlaced;
  return {
    placement,
    linePoints,
    perfectBonus,
    multiplier,
    total: placement + linePoints + perfectBonus,
  };
}
