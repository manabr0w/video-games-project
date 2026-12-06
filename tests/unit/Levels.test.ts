import { describe, expect, it } from 'vitest';
import { buildBoard, countOnBoard, goalTarget, worldOfLevel } from '../../src/core/LevelLoader';
import type { CellKind, Goal, PowerUpType } from '../../src/core/types';
import { getLevel, LEVELS } from '../../src/data/levels';
import uk from '../../src/locales/uk.json';
import en from '../../src/locales/en.json';

/** GDD §10.1 level table for worlds 1–3 (D-31). */
interface Row {
  goals: Goal[];
  moves: number;
  stars: [number, number, number];
  special: Partial<Record<CellKind, number>>;
  start?: PowerUpType[];
  tutorial?: string;
  reward?: Partial<Record<PowerUpType, number>>;
}

const TABLE: Record<number, Row> = {
  1: {
    goals: [{ type: 'score', target: 100 }],
    moves: 30,
    stars: [0, 8, 14],
    special: {},
    tutorial: 'drag',
  },
  2: {
    goals: [{ type: 'lines', target: 3 }],
    moves: 20,
    stars: [0, 8, 12],
    special: {},
    tutorial: 'clear',
  },
  3: {
    goals: [{ type: 'lines', target: 6 }],
    moves: 25,
    stars: [0, 3, 6],
    special: {},
    tutorial: 'combo',
  },
  4: {
    goals: [{ type: 'score', target: 180 }],
    moves: 32,
    stars: [0, 5, 9],
    special: {},
    start: ['bomb'],
    tutorial: 'bomb',
  },
  5: {
    goals: [{ type: 'lines', target: 8 }],
    moves: 32,
    stars: [0, 3, 6],
    special: {},
    tutorial: 'energy',
    reward: { bomb: 1, laser: 1 },
  },
  6: {
    goals: [{ type: 'asteroids' }],
    moves: 20,
    stars: [0, 5, 9],
    special: { asteroid: 4 },
    tutorial: 'asteroid',
  },
  7: { goals: [{ type: 'asteroids' }], moves: 22, stars: [0, 4, 7], special: { asteroid: 7 } },
  8: { goals: [{ type: 'asteroids' }], moves: 26, stars: [0, 4, 7], special: { asteroid: 9 } },
  9: {
    goals: [{ type: 'score', target: 220 }],
    moves: 32,
    stars: [0, 4, 7],
    special: { asteroid: 6 },
  },
  10: {
    goals: [{ type: 'asteroids' }],
    moves: 30,
    stars: [0, 4, 7],
    special: { asteroid: 12 },
    start: ['laser'],
    tutorial: 'laser',
    reward: { reroll: 2, bomb: 1 },
  },
  11: {
    goals: [{ type: 'ice' }],
    moves: 20,
    stars: [0, 5, 9],
    special: { ice: 4 },
    tutorial: 'ice',
  },
  12: {
    goals: [{ type: 'crystals', target: 5 }],
    moves: 22,
    stars: [0, 5, 9],
    special: { crystal: 6 },
    start: ['rotate'],
    tutorial: 'crystal',
  },
  13: {
    goals: [{ type: 'ice' }],
    moves: 26,
    stars: [0, 4, 7],
    special: { ice: 8 },
    tutorial: 'rotate',
  },
  14: {
    goals: [{ type: 'crystals', target: 8 }],
    moves: 27,
    stars: [0, 4, 7],
    special: { crystal: 9, asteroid: 4 },
  },
  15: {
    goals: [{ type: 'crystals', target: 6 }, { type: 'ice' }],
    moves: 30,
    stars: [0, 4, 7],
    special: { crystal: 7, ice: 6 },
    reward: { laser: 2, rotate: 1 },
  },
};

const UK_TITLES = [
  'Перший маяк',
  'Лінія світла',
  'Подвійний спалах',
  'Перший вибух',
  'Маяк Орбіти',
  'Уламки',
  'Дрейф',
  'Щільний потік',
  'Рахунок у поясі',
  'Маяк Поясу',
  'Перший лід',
  'Кристальний пил',
  'Холодне сяйво',
  'Дзеркала туманності',
  'Маяк Туманності',
];

const KINDS: CellKind[] = ['block', 'asteroid', 'ice', 'crystal', 'hole'];

describe('Campaign levels (GDD §10.1, §10.2)', () => {
  it('all 15 levels parse, in order, with ids 1…15 and the matching world', () => {
    expect(LEVELS).toHaveLength(15);
    LEVELS.forEach((lv, i) => {
      expect(lv.id).toBe(i + 1);
      expect(lv.world).toBe(worldOfLevel(lv.id));
      expect(getLevel(lv.id)).toBe(lv);
    });
  });

  it('getLevel rejects unknown ids', () => {
    expect(() => getLevel(0)).toThrow(RangeError);
    expect(() => getLevel(16)).toThrow(RangeError);
    expect(() => getLevel(1.5)).toThrow(RangeError);
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    'level %i follows the §10.1 table',
    (id, lv) => {
      const row = TABLE[id]!;
      expect(lv.goals).toEqual(row.goals);
      expect(lv.moves).toBe(row.moves);
      expect(lv.stars).toEqual(row.stars);
      expect(lv.difficulty).toBe(lv.world === 1 ? 'easy' : 'normal');
      expect(lv.startPowerUps).toEqual(row.start ?? []);
      expect(lv.tutorial).toBe(row.tutorial ?? null);
      expect(lv.reward).toEqual(row.reward ?? null);
      expect(lv.seed).toBe(id * 1000 + 31);
      expect(lv.titleKey).toBe(`level.${id}.title`);
      for (const kind of KINDS) expect(countOnBoard(lv.board, kind)).toBe(row.special[kind] ?? 0);
    },
  );

  it('"all X" goals equal the count on the board; targets never exceed it', () => {
    const kindOf = { asteroids: 'asteroid', crystals: 'crystal', ice: 'ice' } as const;
    for (const lv of LEVELS) {
      for (const g of lv.goals) {
        if (g.type === 'score' || g.type === 'lines') continue;
        const onBoard = countOnBoard(lv.board, kindOf[g.type]);
        if (g.target === undefined) expect(goalTarget(g, lv.board)).toBe(onBoard);
        else expect(g.target).toBeLessThanOrEqual(onBoard);
      }
    }
  });

  it('no row or column is full at the start', () => {
    for (const lv of LEVELS) expect(buildBoard(lv).findFullLines()).toEqual({ rows: [], cols: [] });
  });

  it('special blocks are not all in one row or one column', () => {
    for (const lv of LEVELS) {
      const cells: Array<[number, number]> = [];
      lv.board.forEach((row, r) => [...row].forEach((ch, c) => ch !== '.' && cells.push([r, c])));
      if (cells.length < 2) continue;
      expect(new Set(cells.map(([r]) => r)).size).toBeGreaterThan(1);
      expect(new Set(cells.map(([, c]) => c)).size).toBeGreaterThan(1);
    }
  });

  it('every level has a Ukrainian title, and the same key in en.json', () => {
    const ukDict = uk as Record<string, string>;
    const enDict = en as Record<string, string>;
    LEVELS.forEach((lv, i) => {
      expect(ukDict[lv.titleKey]).toBe(UK_TITLES[i]);
      expect(enDict[lv.titleKey]).toBe(UK_TITLES[i]);
    });
  });
});
