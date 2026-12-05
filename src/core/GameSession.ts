import { Board, type ClearResult } from './Board';
import { Rng } from './Rng';
import { scoreMove, Streak } from './Scoring';
import { ShapeGenerator, difficultyForScore, SET_SIZE } from './ShapeGenerator';
import { getShape } from './Shapes';
import type { Difficulty, Inventory, LevelData, MoveResult, SessionEvent, Shape } from './types';

/** MoveResult plus data the view needs for feedback. */
export interface MoveOutcome extends MoveResult {
  cellsPlaced: number;
  linePoints: number;
  perfectBonus: number;
  clearedCells: ClearResult['cells'];
}

type Handler = (payload: unknown) => void;

const NOT_PLACED: MoveOutcome = Object.freeze({
  placed: false,
  clearedRows: [],
  clearedCols: [],
  destroyed: { blocks: 0, asteroids: 0, crystals: 0, iceBroken: 0, holesClosed: 0 },
  points: 0,
  streak: 0,
  multiplier: 1,
  perfectClear: false,
  cellsPlaced: 0,
  linePoints: 0,
  perfectBonus: 0,
  clearedCells: [],
}) as MoveOutcome;

/**
 * One game run. The MVP supports the endless mode only (level = null):
 * empty 8x8 board, no move limit, difficulty driven by the score (GDD §10.4).
 * Move processing follows GDD §6.5.
 */
export class GameSession {
  readonly board = new Board();
  readonly tray: (Shape | null)[] = [null, null, null];
  readonly seed: number;
  private readonly generator: ShapeGenerator;
  private readonly streakCounter = new Streak();
  private readonly handlers = new Map<SessionEvent, Set<Handler>>();
  private _score = 0;
  private _moves = 0;
  private _gameOver = false;

  constructor(level: LevelData | null, _inventory: Inventory | null, seed?: number) {
    if (level !== null) throw new Error('Campaign levels are not part of the MVP');
    this.seed = seed ?? Rng.randomSeed();
    this.generator = new ShapeGenerator(new Rng(this.seed));
    this.refillTray();
  }

  get score(): number {
    return this._score;
  }
  get moves(): number {
    return this._moves;
  }
  get streak(): number {
    return this.streakCounter.value;
  }
  get gameOver(): boolean {
    return this._gameOver;
  }
  get difficulty(): Difficulty {
    return difficultyForScore(this._score);
  }

  on(event: SessionEvent, handler: Handler): void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler);
  }

  off(event: SessionEvent, handler: Handler): void {
    this.handlers.get(event)?.delete(handler);
  }

  private emit(event: SessionEvent, payload?: unknown): void {
    this.handlers.get(event)?.forEach((h) => h(payload));
  }

  canPlace(trayIndex: number, row: number, col: number): boolean {
    if (this._gameOver) return false;
    const shape = this.tray[trayIndex];
    if (!shape) return false;
    return this.board.canPlace(shape, row, col);
  }

  place(trayIndex: number, row: number, col: number): MoveOutcome {
    // 1. validate placement
    if (!this.canPlace(trayIndex, row, col)) return { ...NOT_PLACED };
    const shape = this.tray[trayIndex] as Shape;

    // 2. put cells on board, moves += 1
    const cellsPlaced = this.board.place(shape, row, col);
    this.tray[trayIndex] = null;
    this._moves++;

    // 3–4. find full lines and clear them simultaneously
    const lines = this.board.findFullLines();
    const lineCount = lines.rows.length + lines.cols.length;
    const cleared = this.board.clearLines(lines);

    // 5. score, streak, perfect clear
    this.streakCounter.register(lineCount);
    const perfectClear = lineCount > 0 && this.board.isEmpty();
    const s = scoreMove({ cellsPlaced, lines: lineCount, streak: this.streak, perfectClear });
    this._score += s.total;

    const outcome: MoveOutcome = {
      placed: true,
      clearedRows: lines.rows,
      clearedCols: lines.cols,
      destroyed: {
        blocks: cleared.blocks,
        asteroids: 0,
        crystals: 0,
        iceBroken: 0,
        holesClosed: 0,
      },
      points: s.total,
      streak: this.streak,
      multiplier: s.multiplier,
      perfectClear,
      cellsPlaced,
      linePoints: s.linePoints,
      perfectBonus: s.perfectBonus,
      clearedCells: cleared.cells,
    };
    this.emit('placed', outcome);
    if (lineCount > 0) this.emit('linesCleared', outcome);

    // 6. goals — none in endless mode
    // 7. new set when the tray is empty
    if (this.tray.every((p) => p === null)) this.refillTray();
    // 8. move limit — none in endless mode
    // 9. game over when nothing fits (no power-ups in the MVP)
    this.checkGameOver();
    return outcome;
  }

  /** Marks the game as over when no tray piece fits anywhere. Returns gameOver. */
  checkGameOver(): boolean {
    if (this._gameOver) return true;
    const anyFits = this.tray.some((p) => p !== null && this.board.fitsAnywhere(p));
    if (!anyFits) {
      this._gameOver = true;
      this.emit('lose', { score: this._score });
    }
    return this._gameOver;
  }

  private refillTray(): void {
    const set = this.generator.generateSet(this.board, this.difficulty);
    for (let i = 0; i < SET_SIZE; i++) this.tray[i] = set[i] ?? null;
    this.emit('trayRefilled', this.tray.slice());
  }

  // ---- Deterministic hooks used by the test API (window.__BP__) and unit tests ----

  setBoard(matrix: ReadonlyArray<ReadonlyArray<number>>): void {
    this.board.fromMatrix(matrix);
  }

  setTray(ids: ReadonlyArray<string | null>): void {
    if (ids.length !== SET_SIZE) throw new Error(`Tray must have ${SET_SIZE} entries`);
    ids.forEach((id, i) => {
      this.tray[i] = id === null ? null : getShape(id);
    });
  }

  setScore(score: number): void {
    this._score = score;
  }
}
