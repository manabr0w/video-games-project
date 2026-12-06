// Level JSON parsing and validation (GDD §10.2) for the 3-world campaign (D-31).
import { Board, BOARD_SIZE } from './Board';
import type { Cell, CellKind, Difficulty, Goal, GoalType, LevelData, PowerUpType } from './types';

/** Campaign size after the scope cut (D-31): worlds 1–3, 5 levels each. */
export const LEVELS_PER_WORLD = 5;
export const CAMPAIGN_WORLDS = 3;
export const CAMPAIGN_LEVELS = LEVELS_PER_WORLD * CAMPAIGN_WORLDS;

export const GOAL_TYPES: ReadonlyArray<GoalType> = [
  'score',
  'lines',
  'asteroids',
  'crystals',
  'ice',
];
const POWER_UPS: ReadonlyArray<PowerUpType> = ['bomb', 'laser', 'reroll', 'rotate'];
const DIFFICULTIES: ReadonlyArray<Difficulty> = ['easy', 'normal', 'hard'];
/** GDD §10.2 tutorial keys, without 'hole' (cut, D-31). */
export const TUTORIAL_KEYS: ReadonlyArray<string> = [
  'drag',
  'clear',
  'combo',
  'bomb',
  'energy',
  'asteroid',
  'laser',
  'ice',
  'crystal',
  'rotate',
];

/** Board characters (GDD §10.2). 'H' (black hole) is not allowed: cut by D-31. */
const BOARD_CELLS: Readonly<Record<string, Cell>> = {
  '.': { kind: 'empty' },
  '#': { kind: 'block', color: 'violet' },
  A: { kind: 'asteroid' },
  I: { kind: 'ice', color: 'cyan' },
  C: { kind: 'crystal' },
};

/** Goal types that count objects on the board, and the cell kind they count. */
const OBJECT_GOALS: Readonly<Partial<Record<GoalType, CellKind>>> = {
  asteroids: 'asteroid',
  crystals: 'crystal',
  ice: 'ice',
};

export class LevelError extends Error {
  constructor(readonly errors: string[]) {
    super(`Invalid level: ${errors.join('; ')}`);
    this.name = 'LevelError';
  }
}

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const isPosInt = (x: unknown): x is number => Number.isInteger(x) && (x as number) > 0;
const isWholeNum = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0;

/** World of a level id: 1–5 → 1, 6–10 → 2, 11–15 → 3. */
export function worldOfLevel(id: number): number {
  return Math.floor((id - 1) / LEVELS_PER_WORLD) + 1;
}

/** Number of cells of `kind` in board rows. */
export function countOnBoard(board: ReadonlyArray<string>, kind: CellKind): number {
  let n = 0;
  for (const row of board) for (const ch of row) if (BOARD_CELLS[ch]?.kind === kind) n++;
  return n;
}

/** The goal's target, or for an object goal without one, all such objects on the board. */
export function goalTarget(goal: Goal, board: ReadonlyArray<string>): number {
  if (goal.target !== undefined) return goal.target;
  const kind = OBJECT_GOALS[goal.type];
  return kind ? countOnBoard(board, kind) : 0;
}

/** Every problem found in `raw`, as readable messages; empty when the level is valid. */
export function validateLevel(raw: unknown): string[] {
  if (!isObj(raw)) return ['level must be a JSON object'];
  const e: string[] = [];
  const { id, world } = raw;

  if (!isPosInt(id) || id > CAMPAIGN_LEVELS) e.push(`id must be an integer 1–${CAMPAIGN_LEVELS}`);
  if (!Number.isInteger(world) || (world as number) < 1 || (world as number) > CAMPAIGN_WORLDS) {
    e.push(`world must be 1–${CAMPAIGN_WORLDS} (world 4 is cut, D-31)`);
  } else if (isPosInt(id) && id <= CAMPAIGN_LEVELS && worldOfLevel(id) !== world) {
    e.push(`level ${id} belongs to world ${worldOfLevel(id)}, not ${String(world)}`);
  }
  if (typeof raw.titleKey !== 'string' || raw.titleKey === '')
    e.push('titleKey must be a non-empty string');
  if (!isWholeNum(raw.seed) || raw.seed > 0xffffffff)
    e.push('seed must be an integer 0–4294967295');
  if (!DIFFICULTIES.includes(raw.difficulty as Difficulty)) {
    e.push(`difficulty must be one of ${DIFFICULTIES.join(', ')}`);
  }

  // board
  const board = raw.board;
  let boardOk = false;
  if (!Array.isArray(board) || board.length !== BOARD_SIZE) {
    e.push(`board must have ${BOARD_SIZE} rows`);
  } else {
    boardOk = true;
    board.forEach((row: unknown, r) => {
      if (typeof row !== 'string' || row.length !== BOARD_SIZE) {
        e.push(`board row ${r} must be a string of ${BOARD_SIZE} characters`);
        boardOk = false;
        return;
      }
      [...row].forEach((ch, c) => {
        if (ch === 'H') {
          e.push(`board (${r},${c}): black holes 'H' are not used in the campaign (D-31)`);
          boardOk = false;
        } else if (!(ch in BOARD_CELLS)) {
          e.push(`board (${r},${c}): unknown character '${ch}' (allowed: . # A I C)`);
          boardOk = false;
        }
      });
    });
  }

  // goals
  const goals = raw.goals;
  if (!Array.isArray(goals) || goals.length === 0) {
    e.push('goals must be a non-empty array');
  } else {
    const seen = new Set<string>();
    goals.forEach((g: unknown, i) => {
      if (!isObj(g) || !GOAL_TYPES.includes(g.type as GoalType)) {
        e.push(`goals[${i}].type must be one of ${GOAL_TYPES.join(', ')}`);
        return;
      }
      const type = g.type as GoalType;
      if (seen.has(type)) e.push(`goals[${i}]: duplicate goal type '${type}'`);
      seen.add(type);
      const kind = OBJECT_GOALS[type];
      if (g.target !== undefined) {
        if (!isPosInt(g.target)) {
          e.push(`goals[${i}].target must be a positive integer`);
        } else if (kind && boardOk && g.target > countOnBoard(board as string[], kind)) {
          e.push(`goals[${i}]: target ${g.target} is more than the ${kind} cells on the board`);
        }
      } else if (!kind) {
        e.push(`goals[${i}]: '${type}' needs a target`);
      } else if (boardOk && countOnBoard(board as string[], kind) === 0) {
        e.push(`goals[${i}]: '${type}' without a target needs at least one '${kind}' on the board`);
      }
    });
  }

  // moves and stars
  if (!isPosInt(raw.moves)) e.push('moves must be a positive integer');
  const stars = raw.stars;
  if (!Array.isArray(stars) || stars.length !== 3 || !stars.every(isWholeNum)) {
    e.push('stars must be 3 whole numbers');
  } else {
    if (stars[0] !== 0) e.push('stars[0] must be 0 (completing the goal = 1 star)');
    if (!(stars[0] < stars[1] && stars[1] < stars[2])) e.push('stars must be strictly ascending');
    if (isPosInt(raw.moves) && stars[2] >= raw.moves) e.push('stars[2] must be less than moves');
  }

  // power-ups and extras
  const start = raw.startPowerUps;
  if (!Array.isArray(start) || !start.every((p) => POWER_UPS.includes(p as PowerUpType))) {
    e.push(`startPowerUps must be an array of ${POWER_UPS.join(', ')}`);
  }
  if (raw.tutorial !== null && !TUTORIAL_KEYS.includes(raw.tutorial as string)) {
    e.push(`tutorial must be null or one of ${TUTORIAL_KEYS.join(', ')}`);
  }
  const reward = raw.reward;
  if (reward !== null) {
    if (!isObj(reward) || Object.keys(reward).length === 0) {
      e.push('reward must be null or a non-empty object');
    } else {
      for (const [k, v] of Object.entries(reward)) {
        if (!POWER_UPS.includes(k as PowerUpType)) e.push(`reward: unknown power-up '${k}'`);
        else if (!isPosInt(v)) e.push(`reward.${k} must be a positive integer`);
      }
    }
  }
  return e;
}

/** Validates `raw` and returns it as LevelData; throws LevelError listing every problem. */
export function parseLevel(raw: unknown): LevelData {
  const errors = validateLevel(raw);
  if (errors.length > 0) throw new LevelError(errors);
  return raw as LevelData;
}

/** Builds the starting board of a level ('#' violet blocks, 'I' cyan ice). */
export function buildBoard(level: LevelData): Board {
  const b = new Board();
  level.board.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const cell = BOARD_CELLS[ch];
      if (!cell) throw new LevelError([`board (${r},${c}): unknown character '${ch}'`]);
      b.setCell(r, c, cell);
    });
  });
  return b;
}
