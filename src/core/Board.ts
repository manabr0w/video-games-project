import { lineHit, noDestroyed, type Destroyed } from './CellRules';
import type { Cell, Shape } from './types';

export const BOARD_SIZE = 8;

export interface FullLines {
  rows: number[];
  cols: number[];
}

export interface ClearedCell {
  row: number;
  col: number;
  color?: Cell['color'];
  /** Kind of the cell before the clear. */
  kind: Cell['kind'];
}

export interface ClearResult {
  /** Normal blocks removed (same as `destroyed.blocks`). */
  blocks: number;
  /** Per-kind counts for MoveResult.destroyed and the level goals (GDD §8). */
  destroyed: Destroyed;
  /** Points from collected crystals (+20 each, no multiplier). */
  points: number;
  /** Cells that became empty, for VFX. */
  cells: ClearedCell[];
  /** Ice cells that lost their layer and stayed on the board as normal blocks. */
  damaged: ClearedCell[];
}

const empty = (): Cell => ({ kind: 'empty' });

/**
 * 8x8 grid (GDD §6.1). Coordinates are (row, col) from (0,0) top-left to (7,7).
 * Endless mode uses only `empty` and `block`; campaign levels add asteroids, ice and
 * crystals (GDD §8). Black holes are representable but cut from the campaign (D-31).
 */
export class Board {
  private cells: Cell[][];

  constructor() {
    this.cells = Array.from({ length: BOARD_SIZE }, () =>
      Array.from({ length: BOARD_SIZE }, empty),
    );
  }

  static inBounds(row: number, col: number): boolean {
    return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
  }

  private assertInBounds(row: number, col: number): void {
    if (!Board.inBounds(row, col)) throw new RangeError(`Cell out of range: ${row},${col}`);
  }

  getCell(row: number, col: number): Cell {
    this.assertInBounds(row, col);
    return this.cells[row]![col]!;
  }

  setCell(row: number, col: number, cell: Cell): void {
    this.assertInBounds(row, col);
    this.cells[row]![col] = { ...cell };
  }

  /** Filled = block, asteroid, ice or crystal. A hole is never filled. */
  isFilled(row: number, col: number): boolean {
    const k = this.getCell(row, col).kind;
    return k === 'block' || k === 'asteroid' || k === 'ice' || k === 'crystal';
  }

  /** A shape can be placed when every cell is inside the board and empty (not filled, not a hole). */
  canPlace(shape: Shape, row: number, col: number): boolean {
    for (const [dr, dc] of shape.cells) {
      const r = row + dr;
      const c = col + dc;
      if (!Board.inBounds(r, c)) return false;
      if (this.cells[r]![c]!.kind !== 'empty') return false;
    }
    return true;
  }

  /** Puts the shape's cells on the board. Returns the number of cells placed. */
  place(shape: Shape, row: number, col: number): number {
    if (!this.canPlace(shape, row, col)) {
      throw new Error(`Cannot place ${shape.id} at ${row},${col}`);
    }
    for (const [dr, dc] of shape.cells) {
      this.cells[row + dr]![col + dc] = { kind: 'block', color: shape.color };
    }
    return shape.cells.length;
  }

  /** Rows and columns whose 8 cells are all filled. */
  findFullLines(): FullLines {
    const rows: number[] = [];
    const cols: number[] = [];
    for (let i = 0; i < BOARD_SIZE; i++) {
      let rowFull = true;
      let colFull = true;
      for (let j = 0; j < BOARD_SIZE; j++) {
        if (!this.isFilled(i, j)) rowFull = false;
        if (!this.isFilled(j, i)) colFull = false;
      }
      if (rowFull) rows.push(i);
      if (colFull) cols.push(i);
    }
    return { rows, cols };
  }

  /**
   * Clears all given lines simultaneously with the GDD §8 rules (CellRules.lineHit); a cell
   * shared by a row and a column is hit once.
   */
  clearLines(lines: FullLines): ClearResult {
    const toClear = new Map<string, { row: number; col: number }>();
    for (const r of lines.rows)
      for (let c = 0; c < BOARD_SIZE; c++) toClear.set(`${r},${c}`, { row: r, col: c });
    for (const c of lines.cols)
      for (let r = 0; r < BOARD_SIZE; r++) toClear.set(`${r},${c}`, { row: r, col: c });
    const result: ClearResult = {
      blocks: 0,
      destroyed: noDestroyed(),
      points: 0,
      cells: [],
      damaged: [],
    };
    for (const { row, col } of toClear.values()) {
      const cell = this.cells[row]![col]!;
      const hit = lineHit(cell, result.destroyed);
      result.points += hit.points;
      const info: ClearedCell = { row, col, color: cell.color, kind: cell.kind };
      (hit.after.kind === 'empty' ? result.cells : result.damaged).push(info);
      this.cells[row]![col] = hit.after;
    }
    result.blocks = result.destroyed.blocks;
    return result;
  }

  fitsAnywhere(shape: Shape): boolean {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (this.canPlace(shape, r, c)) return true;
      }
    }
    return false;
  }

  filledCount(): number {
    let n = 0;
    for (let r = 0; r < BOARD_SIZE; r++)
      for (let c = 0; c < BOARD_SIZE; c++) if (this.isFilled(r, c)) n++;
    return n;
  }

  isEmpty(): boolean {
    return this.filledCount() === 0;
  }

  /** 0 = empty, 1 = filled. Used by the test API and by snapshots. */
  toMatrix(): number[][] {
    return this.cells.map((row) => row.map((cell) => (cell.kind === 'empty' ? 0 : 1)));
  }

  /** Loads a 0/1 matrix (non-zero = block). Colour defaults to cyan. */
  fromMatrix(matrix: ReadonlyArray<ReadonlyArray<number>>): void {
    if (matrix.length !== BOARD_SIZE || matrix.some((r) => r.length !== BOARD_SIZE)) {
      throw new Error(`Matrix must be ${BOARD_SIZE}x${BOARD_SIZE}`);
    }
    this.cells = matrix.map((row) =>
      row.map((v): Cell => (v ? { kind: 'block', color: 'cyan' } : empty())),
    );
  }

  clone(): Board {
    const b = new Board();
    b.cells = this.cells.map((row) => row.map((cell) => ({ ...cell })));
    return b;
  }
}
