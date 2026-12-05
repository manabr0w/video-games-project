import type { ColorId, Shape, ShapeCell, ShapeFamily, SizeTier } from './types';

/** Family definition: base orientation, number of distinct orientations, colour (GDD §6.2, §12). */
export interface FamilyDef {
  family: ShapeFamily;
  base: ReadonlyArray<ShapeCell>;
  variants: number;
  color: ColorId;
}

export const FAMILIES: ReadonlyArray<FamilyDef> = [
  { family: 'dot', base: [[0, 0]], variants: 1, color: 'cyan' },
  {
    family: 'i2',
    base: [
      [0, 0],
      [0, 1],
    ],
    variants: 2,
    color: 'cyan',
  },
  {
    family: 'i3',
    base: [
      [0, 0],
      [0, 1],
      [0, 2],
    ],
    variants: 2,
    color: 'cyan',
  },
  {
    family: 'i4',
    base: [
      [0, 0],
      [0, 1],
      [0, 2],
      [0, 3],
    ],
    variants: 2,
    color: 'cyan',
  },
  {
    family: 'i5',
    base: [
      [0, 0],
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
    ],
    variants: 2,
    color: 'cyan',
  },
  {
    family: 'o2',
    base: [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ],
    variants: 1,
    color: 'yellow',
  },
  {
    family: 'o3',
    base: [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 1],
      [1, 2],
      [2, 0],
      [2, 1],
      [2, 2],
    ],
    variants: 1,
    color: 'yellow',
  },
  {
    family: 'rect',
    base: [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 1],
      [1, 2],
    ],
    variants: 2,
    color: 'yellow',
  },
  {
    family: 'cornerS',
    base: [
      [0, 0],
      [1, 0],
      [1, 1],
    ],
    variants: 4,
    color: 'orange',
  },
  {
    family: 'cornerL',
    base: [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
      [2, 2],
    ],
    variants: 4,
    color: 'orange',
  },
  {
    family: 'l',
    base: [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
    ],
    variants: 4,
    color: 'magenta',
  },
  {
    family: 'j',
    base: [
      [0, 1],
      [1, 1],
      [2, 1],
      [2, 0],
    ],
    variants: 4,
    color: 'magenta',
  },
  {
    family: 't',
    base: [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 1],
    ],
    variants: 4,
    color: 'violet',
  },
  {
    family: 's',
    base: [
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 1],
    ],
    variants: 2,
    color: 'lime',
  },
  {
    family: 'z',
    base: [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 2],
    ],
    variants: 2,
    color: 'lime',
  },
];

/** Shifts cells so that min row = min col = 0 and sorts them row-major. */
export function normalizeCells(cells: ReadonlyArray<ShapeCell>): ShapeCell[] {
  const minR = Math.min(...cells.map((c) => c[0]));
  const minC = Math.min(...cells.map((c) => c[1]));
  return cells
    .map(([r, c]) => [r - minR, c - minC] as ShapeCell)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/** Rotates cells 90° clockwise: (r, c) -> (c, maxRow - r). */
export function rotateCellsCW(cells: ReadonlyArray<ShapeCell>): ShapeCell[] {
  const maxR = Math.max(...cells.map((c) => c[0]));
  return cells.map(([r, c]) => [c, maxR - r] as ShapeCell);
}

function buildCatalog(): Shape[] {
  const out: Shape[] = [];
  for (const fam of FAMILIES) {
    let cells = normalizeCells(fam.base);
    for (let v = 0; v < fam.variants; v++) {
      out.push({ id: `${fam.family}_${v}`, family: fam.family, cells, color: fam.color });
      cells = normalizeCells(rotateCellsCW(cells));
    }
  }
  return out;
}

/** All 37 shape variants. */
export const SHAPES: ReadonlyArray<Shape> = buildCatalog();

const BY_ID = new Map(SHAPES.map((s) => [s.id, s]));

export function getShape(id: string): Shape {
  const s = BY_ID.get(id);
  if (!s) throw new Error(`Unknown shape id: ${id}`);
  return s;
}

/** Next clockwise orientation of the same family (used by the future "Rotate" power-up). */
export function rotateShape(shape: Shape): Shape {
  const fam = FAMILIES.find((f) => f.family === shape.family);
  /* v8 ignore next */
  if (!fam) throw new Error(`Unknown family: ${shape.family}`);
  const idx = Number(shape.id.split('_')[1]);
  return getShape(`${shape.family}_${(idx + 1) % fam.variants}`);
}

/** Generator category: small 1–3 cells, medium 4, large 5–9 (GDD §6.2). */
export function sizeTier(shape: Shape): SizeTier {
  const n = shape.cells.length;
  if (n <= 3) return 'small';
  if (n === 4) return 'medium';
  return 'large';
}

export function shapeBounds(shape: Shape): { rows: number; cols: number } {
  return {
    rows: Math.max(...shape.cells.map((c) => c[0])) + 1,
    cols: Math.max(...shape.cells.map((c) => c[1])) + 1,
  };
}

/** Shapes grouped by tier, in catalog order. */
export const SHAPES_BY_TIER: Readonly<Record<SizeTier, ReadonlyArray<Shape>>> = {
  small: SHAPES.filter((s) => sizeTier(s) === 'small'),
  medium: SHAPES.filter((s) => sizeTier(s) === 'medium'),
  large: SHAPES.filter((s) => sizeTier(s) === 'large'),
};

/** Families grouped by tier (a family always has a single tier). */
export const FAMILIES_BY_TIER: Readonly<Record<SizeTier, ReadonlyArray<FamilyDef>>> = {
  small: FAMILIES.filter((f) => f.base.length <= 3),
  medium: FAMILIES.filter((f) => f.base.length === 4),
  large: FAMILIES.filter((f) => f.base.length >= 5),
};
