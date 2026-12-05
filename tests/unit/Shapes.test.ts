import { describe, expect, it } from 'vitest';
import {
  FAMILIES,
  SHAPES,
  getShape,
  rotateShape,
  normalizeCells,
  sizeTier,
  shapeBounds,
  rotateCellsCW,
} from '../../src/core/Shapes';
import type { ShapeCell } from '../../src/core/types';

const key = (cells: ReadonlyArray<ShapeCell>) =>
  [...cells]
    .map(([r, c]) => `${r},${c}`)
    .sort()
    .join(';');

describe('Shapes catalog (GDD 6.2)', () => {
  it('has 15 families and 37 variants', () => {
    expect(FAMILIES).toHaveLength(15);
    expect(SHAPES).toHaveLength(37);
  });

  it('variant counts per family match the GDD', () => {
    const expected: Record<string, number> = {
      dot: 1,
      i2: 2,
      i3: 2,
      i4: 2,
      i5: 2,
      o2: 1,
      o3: 1,
      rect: 2,
      cornerS: 4,
      cornerL: 4,
      l: 4,
      j: 4,
      t: 4,
      s: 2,
      z: 2,
    };
    for (const [fam, n] of Object.entries(expected)) {
      expect(SHAPES.filter((s) => s.family === fam)).toHaveLength(n);
    }
  });

  it('all variants are distinct and ids are unique', () => {
    expect(new Set(SHAPES.map((s) => s.id)).size).toBe(37);
    const perFamily = new Map<string, Set<string>>();
    for (const s of SHAPES) {
      const set = perFamily.get(s.family) ?? new Set<string>();
      set.add(key(s.cells));
      perFamily.set(s.family, set);
    }
    for (const fam of FAMILIES) {
      expect(perFamily.get(fam.family)?.size).toBe(fam.variants);
    }
  });

  it('cells are normalised (min row = min col = 0)', () => {
    for (const s of SHAPES) {
      expect(Math.min(...s.cells.map((c) => c[0]))).toBe(0);
      expect(Math.min(...s.cells.map((c) => c[1]))).toBe(0);
    }
    expect(
      key(
        normalizeCells([
          [2, 3],
          [3, 3],
        ]),
      ),
    ).toBe(
      key([
        [0, 0],
        [1, 0],
      ]),
    );
  });

  it('colours follow the palette (GDD 12)', () => {
    const color = (f: string) => SHAPES.find((s) => s.family === f)?.color;
    expect(color('dot')).toBe('cyan');
    expect(color('i5')).toBe('cyan');
    expect(color('o2')).toBe('yellow');
    expect(color('rect')).toBe('yellow');
    expect(color('cornerL')).toBe('orange');
    expect(color('l')).toBe('magenta');
    expect(color('j')).toBe('magenta');
    expect(color('t')).toBe('violet');
    expect(color('s')).toBe('lime');
    expect(color('z')).toBe('lime');
  });

  it('rotating 4 times returns the original orientation', () => {
    for (const s of SHAPES) {
      let r = s;
      for (let i = 0; i < 4; i++) r = rotateShape(r);
      expect(r.id).toBe(s.id);
    }
  });

  it('rotation map gives the next clockwise orientation of the same family', () => {
    for (const s of SHAPES) {
      const next = rotateShape(s);
      expect(next.family).toBe(s.family);
      expect(key(next.cells)).toBe(key(normalizeCells(rotateCellsCW(s.cells))));
    }
    expect(rotateShape(getShape('dot_0')).id).toBe('dot_0');
    expect(rotateShape(getShape('o3_0')).id).toBe('o3_0');
  });

  it('size tiers: small 1-3, medium 4, large 5-9', () => {
    expect(sizeTier(getShape('dot_0'))).toBe('small');
    expect(sizeTier(getShape('cornerS_0'))).toBe('small');
    expect(sizeTier(getShape('o2_0'))).toBe('medium');
    expect(sizeTier(getShape('t_0'))).toBe('medium');
    expect(sizeTier(getShape('i5_0'))).toBe('large');
    expect(sizeTier(getShape('o3_0'))).toBe('large');
  });

  it('getShape throws for unknown ids; shapeBounds gives rows/cols', () => {
    expect(() => getShape('nope')).toThrow();
    expect(shapeBounds(getShape('i4_0'))).toEqual({ rows: 1, cols: 4 });
    expect(shapeBounds(getShape('i4_1'))).toEqual({ rows: 4, cols: 1 });
    expect(shapeBounds(getShape('o3_0'))).toEqual({ rows: 3, cols: 3 });
  });
});
