import { Board, BOARD_SIZE, type ClearResult } from './Board';
import { Energy, ENERGY_RNG_STREAM } from './Energy';
import {
  applyBomb,
  applyLaser,
  canBomb,
  canLaser,
  canRotate,
  INVENTORY_CAP,
  noDestroyed,
  type AffectedCell,
  type Destroyed,
} from './PowerUps';
import { Rng } from './Rng';
import { scoreMove, Streak } from './Scoring';
import { ShapeGenerator, difficultyForScore, SET_SIZE } from './ShapeGenerator';
import { getShape, rotateShape } from './Shapes';
import type {
  Difficulty,
  Inventory,
  LevelData,
  MoveResult,
  PowerUpTarget,
  PowerUpType,
  SessionEvent,
  Shape,
} from './types';

/** MoveResult plus data the view needs for feedback. */
export interface MoveOutcome extends MoveResult {
  cellsPlaced: number;
  linePoints: number;
  perfectBonus: number;
  clearedCells: ClearResult['cells'];
}

/** Result of a power-up that was applied (GameSession.usePowerUp). */
export interface PowerUpEffect {
  type: PowerUpType;
  /** Points added to the score (bomb, laser, collected crystals); never multiplied. */
  points: number;
  destroyed: Destroyed;
  /** Board cells changed by a bomb or laser, with their state before and after. */
  cells: AffectedCell[];
  /** Laser: the cleared line. */
  line?: { line: 'row' | 'col'; index: number };
  /** Rotate: the tray slot that was rotated. */
  trayIndex?: number;
  /** Tray after the power-up. */
  tray: (Shape | null)[];
}

/** Payload of 'energyFull': one per granted power-up. */
export interface EnergyReward {
  type: PowerUpType;
  /** true when the inventory already held INVENTORY_CAP of this type: the caller grants 10 ✦. */
  converted: boolean;
  /** Meter value after the reward (overflow carried). */
  energy: number;
}

export type LoseReason = 'noSpace' | 'surrender';

/** Payload of 'lose'. */
export interface LosePayload {
  score: number;
  reason: LoseReason;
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
 *
 * Power-ups (GDD §9) are on when an inventory is passed; with `null` they are off and the
 * session behaves as in the MVP (no energy, game over as soon as nothing fits).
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
  private _stuck = false;
  private readonly _inventory: Inventory | null;
  private readonly energyMeter: Energy;

  constructor(level: LevelData | null, inventory: Inventory | null, seed?: number) {
    if (level !== null) throw new Error('Campaign levels are not part of the MVP');
    this.seed = seed ?? Rng.randomSeed();
    this._inventory = inventory === null ? null : { ...inventory };
    this.generator = new ShapeGenerator(new Rng(this.seed));
    this.energyMeter = new Energy(new Rng(Rng.deriveSeed(this.seed, ENERGY_RNG_STREAM)));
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
  /** Nothing fits but power-ups can still be used (GDD §6.5 step 9). */
  get stuck(): boolean {
    return this._stuck;
  }
  /** Energy meter, 0…7 (always 0 when power-ups are off). */
  get energy(): number {
    return this.energyMeter.value;
  }
  /** A copy of the current inventory, or null when power-ups are off. */
  get inventory(): Inventory | null {
    return this._inventory === null ? null : { ...this._inventory };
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
    // 5. energy: only lines cleared by placing a piece count
    if (this._inventory !== null) {
      for (const type of this.energyMeter.add(lineCount)) this.grantEnergyReward(type);
    }

    // 6. goals — none in endless mode
    // 7. new set when the tray is empty
    if (this.tray.every((p) => p === null)) this.refillTray();
    // 8. move limit — none in endless mode
    // 9. nothing fits: stuck if power-ups can help, otherwise game over
    this.checkGameOver();
    return outcome;
  }

  /**
   * GDD §6.5 step 9. When no tray piece fits: with a usable power-up the session becomes
   * `stuck` (emits 'stuck' on entering that state) and waits; otherwise the game is over.
   * When a piece fits again, `stuck` is cleared. Returns gameOver.
   */
  checkGameOver(): boolean {
    if (this._gameOver) return true;
    const anyFits = this.tray.some((p) => p !== null && this.board.fitsAnywhere(p));
    if (anyFits) {
      this._stuck = false;
    } else if (this.hasPowerUps()) {
      if (!this._stuck) {
        this._stuck = true;
        this.emit('stuck', { score: this._score });
      }
    } else {
      this.end('noSpace');
    }
    return this._gameOver;
  }

  /** «Здатися» (GDD §9): ends the run at once. Returns false when it is already over. */
  surrender(): boolean {
    if (this._gameOver) return false;
    this.end('surrender');
    return true;
  }

  private end(reason: LoseReason): void {
    this._gameOver = true;
    this._stuck = false;
    const payload: LosePayload = { score: this._score, reason };
    this.emit('lose', payload);
  }

  // ---- Power-ups (GDD §9) ----

  /** True when at least one power-up in the inventory can be used right now. */
  hasPowerUps(): boolean {
    if (this._gameOver || this._inventory === null) return false;
    const inv = this._inventory;
    return (
      inv.reroll > 0 ||
      (inv.rotate > 0 && this.tray.some((p) => canRotate(p))) ||
      ((inv.bomb > 0 || inv.laser > 0) && this.boardHasTargets())
    );
  }

  private boardHasTargets(): boolean {
    for (let r = 0; r < BOARD_SIZE; r++)
      for (let c = 0; c < BOARD_SIZE; c++)
        if (this.board.getCell(r, c).kind !== 'empty') return true;
    return false;
  }

  /**
   * Whether `usePowerUp(type, target)` would do something. Targets: bomb `{ cell }`,
   * laser `{ line, index }`, rotate `{ trayIndex }`, reroll none.
   */
  canUsePowerUp(type: PowerUpType, target?: PowerUpTarget): boolean {
    if (this._gameOver || this._inventory === null) return false;
    if (!(this._inventory[type] > 0)) return false;
    switch (type) {
      case 'bomb':
        return target !== undefined && 'cell' in target && canBomb(this.board, ...target.cell);
      case 'laser':
        return (
          target !== undefined &&
          'line' in target &&
          canLaser(this.board, target.line, target.index)
        );
      case 'rotate':
        return (
          target !== undefined && 'trayIndex' in target && canRotate(this.tray[target.trayIndex])
        );
      case 'reroll':
        return true;
      default:
        return false;
    }
  }

  /**
   * Applies a power-up and spends one from the inventory. Returns null when nothing was done
   * (power-ups off, none left, game over, invalid target) — then nothing is spent.
   * A power-up is not a move: `moves`, the streak and the energy meter do not change.
   */
  usePowerUp(type: PowerUpType, target?: PowerUpTarget): PowerUpEffect | null {
    if (!this.canUsePowerUp(type, target)) return null;
    const effect: PowerUpEffect = {
      type,
      points: 0,
      destroyed: noDestroyed(),
      cells: [],
      tray: [],
    };
    // canUsePowerUp has checked the target shape for each type.
    switch (type) {
      case 'bomb': {
        const t = target as { cell: [number, number] };
        Object.assign(effect, applyBomb(this.board, ...t.cell));
        break;
      }
      case 'laser': {
        const t = target as { line: 'row' | 'col'; index: number };
        Object.assign(effect, applyLaser(this.board, t.line, t.index));
        effect.line = { line: t.line, index: t.index };
        break;
      }
      case 'rotate': {
        const i = (target as { trayIndex: number }).trayIndex;
        this.tray[i] = rotateShape(this.tray[i] as Shape);
        effect.trayIndex = i;
        break;
      }
      case 'reroll':
        this.refillTray();
        break;
    }
    (this._inventory as Inventory)[type]--;
    this._score += effect.points;
    effect.tray = this.tray.slice();
    this.emit('powerUpUsed', effect);
    // Re-check step 9: using the last power-up without freeing space ends the run.
    this.checkGameOver();
    return effect;
  }

  /** Puts an energy reward into the inventory, or converts it when the type is at the cap. */
  private grantEnergyReward(type: PowerUpType): void {
    const inv = this._inventory as Inventory;
    const converted = inv[type] >= INVENTORY_CAP;
    if (!converted) inv[type]++;
    const reward: EnergyReward = { type, converted, energy: this.energyMeter.value };
    this.emit('energyFull', reward);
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
