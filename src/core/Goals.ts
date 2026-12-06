// Level goals and stars (GDD §10.1, §10.2).
import type { Destroyed } from './CellRules';
import { goalTarget } from './LevelLoader';
import type { GoalType, LevelData } from './types';

export interface GoalState {
  type: GoalType;
  target: number;
  /** Progress so far, capped at `target`. */
  current: number;
  done: boolean;
}

/** What one move or power-up contributed to the goals. */
export interface GoalInput {
  /** Total score after the action (the score goal is absolute). */
  score: number;
  /** Lines cleared, by a piece or by the Laser. */
  lines: number;
  destroyed: Destroyed;
}

/**
 * Progress of a level's sub-goals; the level is won when all of them are done.
 * Object goals count what was destroyed by any source: line clears, Bomb and Laser
 * (`asteroids` → asteroids destroyed, `crystals` → collected, `ice` → ice layers broken).
 */
export class Goals {
  private readonly targets: Array<{ type: GoalType; target: number }>;
  private readonly progress = new Map<GoalType, number>();

  constructor(level: LevelData) {
    this.targets = level.goals.map((g) => ({ type: g.type, target: goalTarget(g, level.board) }));
    for (const t of this.targets) this.progress.set(t.type, 0);
  }

  /** Adds an action's results. Returns true when any goal's progress changed. */
  update(input: GoalInput): boolean {
    const before = this.states().map((s) => s.current);
    for (const { type } of this.targets) {
      const add =
        type === 'lines'
          ? input.lines
          : type === 'asteroids'
            ? input.destroyed.asteroids
            : type === 'crystals'
              ? input.destroyed.crystals
              : type === 'ice'
                ? input.destroyed.iceBroken
                : 0;
      const value = type === 'score' ? input.score : (this.progress.get(type) ?? 0) + add;
      this.progress.set(type, value);
    }
    return this.states().some((s, i) => s.current !== before[i]);
  }

  states(): GoalState[] {
    return this.targets.map(({ type, target }) => {
      const current = Math.min(this.progress.get(type) ?? 0, target);
      return { type, target, current, done: current >= target };
    });
  }

  get done(): boolean {
    return this.states().every((s) => s.done);
  }
}

/**
 * Stars for a won level: how many thresholds `movesLeft` reaches (GDD §10.1).
 * The first threshold is 0, so a win always gives at least 1 star.
 */
export function starsForMovesLeft(
  movesLeft: number,
  thresholds: readonly [number, number, number],
): number {
  return thresholds.filter((t) => movesLeft >= t).length;
}
