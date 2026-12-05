// Shared core types (GDD §14.3). Pure TypeScript, no Phaser imports.

export type ColorId = 'cyan' | 'yellow' | 'orange' | 'magenta' | 'violet' | 'lime';
export type CellKind = 'empty' | 'block' | 'asteroid' | 'ice' | 'crystal' | 'hole';
export interface Cell {
  kind: CellKind;
  color?: ColorId;
  iceHp?: 1 | 2;
  holeCharge?: number;
}

export type ShapeFamily =
  | 'dot'
  | 'i2'
  | 'i3'
  | 'i4'
  | 'i5'
  | 'o2'
  | 'o3'
  | 'rect'
  | 'cornerS'
  | 'cornerL'
  | 'l'
  | 'j'
  | 't'
  | 's'
  | 'z';

/** A cell offset inside a shape: [row, col], normalised so min row = min col = 0. */
export type ShapeCell = readonly [row: number, col: number];

export interface Shape {
  id: string;
  family: ShapeFamily;
  cells: ReadonlyArray<ShapeCell>;
  color: ColorId;
}

export type SizeTier = 'small' | 'medium' | 'large';
export type Difficulty = 'easy' | 'normal' | 'hard';

// ---- Declared for later stages (campaign, power-ups); not implemented in the MVP ----
export type PowerUpType = 'bomb' | 'laser' | 'reroll' | 'rotate';
export type GoalType = 'score' | 'lines' | 'asteroids' | 'crystals' | 'ice';
export interface Goal {
  type: GoalType;
  target?: number;
}
export interface LevelData {
  id: number;
  world: 1 | 2 | 3 | 4;
  titleKey: string;
  seed: number;
  difficulty: Difficulty;
  goals: Goal[];
  moves: number;
  stars: [number, number, number];
  board: string[];
  startPowerUps: PowerUpType[];
  tutorial: string | null;
  reward: Partial<Record<PowerUpType, number>> | null;
}
export type Inventory = Record<PowerUpType, number>;
export type PowerUpTarget =
  | { cell: [row: number, col: number] }
  | { line: 'row' | 'col'; index: number }
  | { trayIndex: number };
// -----------------------------------------------------------------------------------

export type SessionEvent =
  | 'placed'
  | 'linesCleared'
  | 'trayRefilled'
  | 'goalProgress'
  | 'energyFull'
  | 'powerUpUsed'
  | 'stuck'
  | 'win'
  | 'lose';

export interface MoveResult {
  placed: boolean;
  clearedRows: number[];
  clearedCols: number[];
  destroyed: {
    blocks: number;
    asteroids: number;
    crystals: number;
    iceBroken: number;
    holesClosed: number;
  };
  points: number;
  streak: number;
  multiplier: number;
  perfectClear: boolean;
}
