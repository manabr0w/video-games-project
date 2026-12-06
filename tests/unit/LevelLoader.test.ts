import { describe, expect, it } from 'vitest';
import {
  buildBoard,
  CAMPAIGN_LEVELS,
  countOnBoard,
  goalTarget,
  LevelError,
  parseLevel,
  validateLevel,
  worldOfLevel,
} from '../../src/core/LevelLoader';
import type { LevelData } from '../../src/core/types';

/** The GDD §10.2 example (level 7, world 2). Its board has 6 asteroids (§10.1 lists 7). */
const level7 = (): LevelData => ({
  id: 7,
  world: 2,
  titleKey: 'level.7.title',
  seed: 7031,
  difficulty: 'normal',
  goals: [{ type: 'asteroids' }],
  moves: 22,
  stars: [0, 4, 7],
  board: [
    '........',
    '..A.....',
    '......A.',
    '...AA...',
    '........',
    '.A......',
    '......A.',
    '........',
  ],
  startPowerUps: [],
  tutorial: null,
  reward: null,
});

/** Validation errors for level 7 with some fields replaced. */
const errorsFor = (patch: Record<string, unknown>) => validateLevel({ ...level7(), ...patch });

describe('LevelLoader — valid levels (GDD §10.2)', () => {
  it('accepts the GDD example', () => {
    expect(validateLevel(level7())).toEqual([]);
    expect(parseLevel(level7())).toEqual(level7());
  });

  it('accepts every board character, tutorial keys, start power-ups and a reward', () => {
    const lv = {
      ...level7(),
      id: 15,
      world: 3,
      goals: [{ type: 'crystals', target: 2 }, { type: 'ice' }, { type: 'score', target: 50 }],
      board: ['#.AIC...', ...Array(6).fill('........'), '.......C'],
      startPowerUps: ['bomb', 'rotate'],
      tutorial: 'crystal',
      reward: { laser: 2, rotate: 1 },
    };
    expect(validateLevel(lv)).toEqual([]);
  });

  it('builds the board: # violet block, A asteroid, I cyan ice, C crystal', () => {
    const lv = { ...level7(), board: ['#AIC....', ...Array(7).fill('........')] };
    const b = buildBoard(lv);
    expect(b.getCell(0, 0)).toEqual({ kind: 'block', color: 'violet' });
    expect(b.getCell(0, 1)).toEqual({ kind: 'asteroid' });
    expect(b.getCell(0, 2)).toEqual({ kind: 'ice', color: 'cyan' });
    expect(b.getCell(0, 3)).toEqual({ kind: 'crystal' });
    expect(b.getCell(0, 4)).toEqual({ kind: 'empty' });
    expect(b.filledCount()).toBe(4);
  });

  it('buildBoard refuses a board that was not validated', () => {
    expect(() =>
      buildBoard({ ...level7(), board: ['H.......', ...Array(7).fill('........')] }),
    ).toThrow(LevelError);
  });

  it('a goal without target means all such objects on the board', () => {
    expect(countOnBoard(level7().board, 'asteroid')).toBe(6);
    expect(goalTarget({ type: 'asteroids' }, level7().board)).toBe(6);
    expect(goalTarget({ type: 'asteroids', target: 3 }, level7().board)).toBe(3);
    expect(goalTarget({ type: 'score' }, level7().board)).toBe(0);
  });

  it('worldOfLevel and campaign size follow D-31', () => {
    expect(CAMPAIGN_LEVELS).toBe(15);
    expect([1, 5, 6, 10, 11, 15].map(worldOfLevel)).toEqual([1, 1, 2, 2, 3, 3]);
  });
});

describe('LevelLoader — rejected files', () => {
  it.each<[string, Record<string, unknown>, RegExp]>([
    ['id 0', { id: 0 }, /id must be an integer 1–15/],
    ['id 16 (world 4 is cut)', { id: 16, world: 4 }, /id must be an integer 1–15/],
    ['id not an integer', { id: 'seven' }, /id must be/],
    ['world 4', { world: 4 }, /world must be 1–3/],
    ['world not matching the id', { world: 3 }, /level 7 belongs to world 2, not 3/],
    ['empty titleKey', { titleKey: '' }, /titleKey/],
    ['negative seed', { seed: -1 }, /seed/],
    ['unknown difficulty', { difficulty: 'insane' }, /difficulty must be one of/],
    ['7 board rows', { board: Array(7).fill('........') }, /board must have 8 rows/],
    ['board not an array', { board: '........' }, /board must have 8 rows/],
    ['short row', { board: ['.......', ...Array(7).fill('........')] }, /row 0 must be a string/],
    [
      'unknown character',
      { board: ['....X...', ...Array(7).fill('........')] },
      /unknown character 'X'/,
    ],
    ['no goals', { goals: [] }, /goals must be a non-empty array/],
    ['unknown goal type', { goals: [{ type: 'holes' }] }, /goals\[0\]\.type must be one of/],
    ['duplicate goal', { goals: [{ type: 'asteroids' }, { type: 'asteroids' }] }, /duplicate goal/],
    ['score goal without target', { goals: [{ type: 'score' }] }, /'score' needs a target/],
    ['lines goal without target', { goals: [{ type: 'lines' }] }, /'lines' needs a target/],
    ['target 0', { goals: [{ type: 'lines', target: 0 }] }, /target must be a positive integer/],
    [
      'target above board count',
      { goals: [{ type: 'asteroids', target: 8 }] },
      /more than the asteroid/,
    ],
    [
      '"all crystals" with none on the board',
      { goals: [{ type: 'crystals' }] },
      /at least one 'crystal'/,
    ],
    ['moves 0', { moves: 0 }, /moves must be a positive integer/],
    ['stars with 2 entries', { stars: [0, 4] }, /stars must be 3 whole numbers/],
    ['first threshold not 0', { stars: [1, 4, 7] }, /stars\[0\] must be 0/],
    ['thresholds not ascending', { stars: [0, 7, 4] }, /strictly ascending/],
    ['equal thresholds', { stars: [0, 4, 4] }, /strictly ascending/],
    ['threshold not below moves', { stars: [0, 4, 22] }, /stars\[2\] must be less than moves/],
    ['unknown start power-up', { startPowerUps: ['nuke'] }, /startPowerUps/],
    ['unknown tutorial', { tutorial: 'hole' }, /tutorial must be null or one of/],
    ['empty reward', { reward: {} }, /reward must be null or a non-empty object/],
    ['unknown reward type', { reward: { nuke: 1 } }, /unknown power-up 'nuke'/],
    ['reward count 0', { reward: { bomb: 0 } }, /reward\.bomb must be a positive integer/],
  ])('%s', (_name, patch, message) => {
    const errors = errorsFor(patch);
    expect(errors.some((e) => message.test(e))).toBe(true);
  });

  it("rejects black holes 'H' with a message that names D-31", () => {
    const errors = errorsFor({ board: ['...H....', ...level7().board.slice(1)] });
    expect(errors).toEqual(["board (0,3): black holes 'H' are not used in the campaign (D-31)"]);
  });

  it('rejects non-objects', () => {
    expect(validateLevel(null)).toEqual(['level must be a JSON object']);
    expect(validateLevel([])).toEqual(['level must be a JSON object']);
  });

  it('parseLevel throws a LevelError listing every problem', () => {
    try {
      parseLevel({ ...level7(), moves: 0, world: 9 });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(LevelError);
      const e = err as LevelError;
      expect(e.errors).toHaveLength(2); // world and moves; the stars-vs-moves check needs valid moves
      expect(e.message).toMatch(/^Invalid level: world must be 1–3/);
    }
  });
});
