// Headless greedy bot for checking that campaign levels are playable (`npm run levels:check`).
// It is a balancing aid, not a test: CI does not run it.
import { BOARD_SIZE, type Board } from '../src/core/Board';
import { noDestroyed } from '../src/core/CellRules';
import { GameSession, type WinPayload } from '../src/core/GameSession';
import { lineCells } from '../src/core/PowerUps';
import { getShape } from '../src/core/Shapes';
import type { CellKind, GoalType, LevelData, PowerUpType, Shape } from '../src/core/types';

export interface BotResult {
  id: number;
  won: boolean;
  movesUsed: number;
  movesLeft: number;
  stars: number;
  score: number;
  /** Goal progress at the end, e.g. "5/6 + 6/6". */
  goals: string;
  /** Start power-ups the bot had to use. */
  powerUpsUsed: number;
  reason: string;
}

const GOAL_KIND: Partial<Record<GoalType, CellKind>> = {
  asteroids: 'asteroid',
  crystals: 'crystal',
  ice: 'ice',
};

interface Step {
  slot: number;
  row: number;
  col: number;
}

interface Plan {
  board: Board;
  steps: Step[];
  /** Goal progress collected along the way (weighted). */
  progress: number;
  lines: number;
  used: Set<number>;
}

/** Beam width per piece when planning the whole tray. */
const BEAM = 6;
const BIG_PIECES = [getShape('o3_0'), getShape('i5_0'), getShape('i5_1'), getShape('l_0')];

/** Cells of `kind` still on the board. */
function remaining(board: Board, kinds: ReadonlySet<CellKind>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let r = 0; r < BOARD_SIZE; r++)
    for (let c = 0; c < BOARD_SIZE; c++) if (kinds.has(board.getCell(r, c).kind)) out.push([r, c]);
  return out;
}

/** Empty cells whose four neighbours are all filled or off the board: hard to use later. */
function isolatedEmpties(board: Board): number {
  let n = 0;
  for (let r = 0; r < BOARD_SIZE; r++)
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board.getCell(r, c).kind !== 'empty') continue;
      const open = (
        [
          [r - 1, c],
          [r + 1, c],
          [r, c - 1],
          [r, c + 1],
        ] as const
      ).some(
        ([rr, cc]) =>
          rr >= 0 &&
          rr < BOARD_SIZE &&
          cc >= 0 &&
          cc < BOARD_SIZE &&
          board.getCell(rr, cc).kind === 'empty',
      );
      if (!open) n++;
    }
  return n;
}

/** How many big pieces still have room: keeps the board open for the next trays. */
function roomForBigPieces(board: Board): number {
  return BIG_PIECES.filter((p) => board.fitsAnywhere(p)).length;
}

function goalKinds(level: LevelData): Set<CellKind> {
  const kinds = new Set<CellKind>();
  for (const g of level.goals) {
    const k = GOAL_KIND[g.type];
    if (k) kinds.add(k);
  }
  return kinds;
}

/** Places a piece on a copy of the board and measures the goal progress it made. */
function simulate(
  level: LevelData,
  plan: Plan,
  slot: number,
  shape: Shape,
  row: number,
  col: number,
): Plan {
  const board = plan.board.clone();
  const cells = board.place(shape, row, col);
  const lines = board.findFullLines();
  const lineCount = lines.rows.length + lines.cols.length;
  const cleared = lineCount > 0 ? board.clearLines(lines) : { destroyed: noDestroyed(), points: 0 };
  let progress = 0;
  for (const g of level.goals) {
    if (g.type === 'asteroids') progress += cleared.destroyed.asteroids * 3;
    if (g.type === 'crystals') progress += cleared.destroyed.crystals * 3;
    if (g.type === 'ice') progress += cleared.destroyed.iceBroken * 3;
    if (g.type === 'lines') progress += lineCount * 2;
    if (g.type === 'score') progress += (cells + lineCount * 12 + cleared.points) / 10;
  }
  return {
    board,
    steps: [...plan.steps, { slot, row, col }],
    progress: plan.progress + progress,
    lines: plan.lines + lineCount,
    used: new Set([...plan.used, slot]),
  };
}

/** Value of a plan: goal progress first, then lines towards goal objects, then open space. */
function value(level: LevelData, plan: Plan): number {
  const board = plan.board;
  let readiness = 0;
  const seen = new Set<string>();
  for (const [r, c] of remaining(board, goalKinds(level))) {
    for (const [line, index] of [
      ['row', r],
      ['col', c],
    ] as const) {
      const key = `${line}${index}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const filled = lineCells(line, index).filter(([rr, cc]) => board.isFilled(rr, cc)).length;
      readiness += (filled / BOARD_SIZE) ** 2;
    }
  }
  const empties = BOARD_SIZE * BOARD_SIZE - board.filledCount();
  return (
    plan.progress * 100 +
    plan.lines * 20 +
    readiness * 6 +
    empties * 0.5 -
    isolatedEmpties(board) * 5 +
    roomForBigPieces(board) * 8
  );
}

/**
 * Plans the remaining tray pieces (in any order) with a beam search and returns the first
 * step of the best plan; re-planned after every move because refills are not known.
 */
function bestStep(session: GameSession, level: LevelData): Step | null {
  const pieces = session.tray
    .map((shape, slot) => ({ shape, slot }))
    .filter((p): p is { shape: Shape; slot: number } => p.shape !== null);
  let beam: Plan[] = [{ board: session.board, steps: [], progress: 0, lines: 0, used: new Set() }];
  let best: Plan | null = null;
  for (let depth = 0; depth < pieces.length; depth++) {
    const next: Array<{ plan: Plan; v: number }> = [];
    for (const plan of beam) {
      for (const { shape, slot } of pieces) {
        if (plan.used.has(slot)) continue;
        for (let row = 0; row < BOARD_SIZE; row++)
          for (let col = 0; col < BOARD_SIZE; col++) {
            if (!plan.board.canPlace(shape, row, col)) continue;
            const p = simulate(level, plan, slot, shape, row, col);
            next.push({ plan: p, v: value(level, p) });
          }
      }
    }
    if (next.length === 0) break;
    next.sort((x, y) => y.v - x.v);
    beam = next.slice(0, BEAM).map((n) => n.plan);
    // A deeper plan that places more pieces is preferred over a shorter one.
    best = beam[0]!;
  }
  return best?.steps[0] ?? null;
}

/** When stuck, use a start power-up: Bomb on the fullest 3x3, Laser on the fullest line. */
function rescue(session: GameSession): boolean {
  const order: PowerUpType[] = ['reroll', 'laser', 'bomb', 'rotate'];
  for (const type of order) {
    if (session.powerUpCount(type) === 0) continue;
    if (type === 'reroll' && session.usePowerUp('reroll')) return true;
    if (type === 'rotate') {
      for (let i = 0; i < 3; i++) if (session.usePowerUp('rotate', { trayIndex: i })) return true;
    }
    if (type === 'laser') {
      let best: { line: 'row' | 'col'; index: number; n: number } | null = null;
      for (const line of ['row', 'col'] as const)
        for (let index = 0; index < BOARD_SIZE; index++) {
          const n = lineCells(line, index).filter(([r, c]) => session.board.isFilled(r, c)).length;
          if (!best || n > best.n) best = { line, index, n };
        }
      if (best && session.usePowerUp('laser', { line: best.line, index: best.index })) return true;
    }
    if (type === 'bomb') {
      let best: { cell: [number, number]; n: number } | null = null;
      for (let r = 0; r < BOARD_SIZE; r++)
        for (let c = 0; c < BOARD_SIZE; c++) {
          let n = 0;
          for (let dr = -1; dr <= 1; dr++)
            for (let dc = -1; dc <= 1; dc++) {
              const rr = r + dr;
              const cc = c + dc;
              if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && session.board.isFilled(rr, cc)) n++;
            }
          if (!best || n > best.n) best = { cell: [r, c], n };
        }
      if (best && session.usePowerUp('bomb', { cell: best.cell })) return true;
    }
  }
  return false;
}

/** Plays a level with its seed, no saved power-ups (start power-ups only when stuck). */
export function playLevel(level: LevelData): BotResult {
  const session = new GameSession(level, null);
  let win: WinPayload | null = null;
  let reason = '';
  let powerUpsUsed = 0;
  session.on('win', (p) => (win = p as WinPayload));
  session.on('lose', (p) => (reason = (p as { reason: string }).reason));
  while (!session.gameOver) {
    if (session.stuck) {
      if (!rescue(session)) session.surrender();
      else powerUpsUsed++;
      continue;
    }
    const move = bestStep(session, level);
    if (!move) break;
    session.place(move.slot, move.row, move.col);
  }
  const w = win as WinPayload | null;
  return {
    id: level.id,
    won: w !== null,
    movesUsed: session.moves,
    movesLeft: session.movesLeft ?? 0,
    stars: w?.stars ?? 0,
    score: session.score,
    goals: (session.goals ?? []).map((g) => `${g.current}/${g.target}`).join(' + '),
    powerUpsUsed,
    reason: w ? 'win' : reason,
  };
}
