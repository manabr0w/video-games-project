// The prepared profiles in docs/testing/saves/ (GDD §20) import as intended and describe the
// state their file names promise; the invalid ones are rejected.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { INVENTORY_CAP } from '../../src/core/PowerUps';
import { canBuy, isLevelUnlocked, isWorldUnlocked, totalStars } from '../../src/services/Economy';
import { campaignStars, MAX_CAMPAIGN_STARS } from '../../src/services/Records';
import {
  defaultSave,
  MAX_HIGH_SCORES,
  normalizeSave,
  parseImport,
  type SaveData,
} from '../../src/services/SaveService';

const DIR = join(__dirname, '../../docs/testing/saves');
const text = (name: string) => readFileSync(join(DIR, name), 'utf8');

/** Imports a valid file; fails the test with the parser's error otherwise. */
function load(name: string): SaveData {
  const r = parseImport(text(name));
  if (!r.ok) throw new Error(`${name}: ${r.error}`);
  return r.data;
}

const VALID = [
  'new-player.json',
  'world2-locked-4-stars.json',
  'world2-open-5-stars.json',
  'world3-locked-14-stars.json',
  'world3-open.json',
  'full-inventory.json',
  'rich-empty-inventory.json',
  'no-stardust.json',
  'all-45-stars-top10.json',
];

const INVALID: Record<string, 'json' | 'schema'> = {
  'invalid-broken.json': 'json',
  'invalid-wrong-types.json': 'schema',
  'invalid-future-version.json': 'schema',
};

describe('Prepared test saves (docs/testing/saves)', () => {
  it('the folder holds exactly the listed files', () => {
    expect(readdirSync(DIR).sort()).toEqual([...VALID, ...Object.keys(INVALID)].sort());
  });

  it.each(VALID)('%s imports unchanged (already normalised, no unknown keys)', (name) => {
    const data = load(name);
    expect(data).toEqual(JSON.parse(text(name)));
    expect(normalizeSave(data)).toEqual(data);
  });

  it.each(Object.entries(INVALID))('%s is rejected with error %s', (name, error) => {
    expect(parseImport(text(name))).toEqual({ ok: false, error });
  });

  it('new-player: the default profile', () => {
    expect(load('new-player.json')).toEqual(defaultSave('uk'));
  });

  it('world2-locked-4-stars: 4 ★, levels 1–5 open, world 2 locked (TC-17)', () => {
    const s = load('world2-locked-4-stars.json');
    expect(totalStars(s)).toBe(4);
    expect(isLevelUnlocked(s, 5)).toBe(true);
    expect(isWorldUnlocked(s, 2)).toBe(false);
    expect(isLevelUnlocked(s, 6)).toBe(false);
  });

  it('world2-open-5-stars: 5 ★ with level 5 cleared opens world 2 (TC-17)', () => {
    const s = load('world2-open-5-stars.json');
    expect(totalStars(s)).toBe(5);
    expect(isWorldUnlocked(s, 2)).toBe(true);
    expect(isLevelUnlocked(s, 6)).toBe(true);
    expect(isLevelUnlocked(s, 7)).toBe(false);
  });

  it('world3-locked-14-stars: level 10 cleared but 14 ★ < 15 (TC-17)', () => {
    const s = load('world3-locked-14-stars.json');
    expect(totalStars(s)).toBe(14);
    expect(isLevelUnlocked(s, 10)).toBe(true);
    expect(s.levels['10']!.stars).toBeGreaterThan(0);
    expect(isWorldUnlocked(s, 3)).toBe(false);
    expect(isLevelUnlocked(s, 11)).toBe(false);
  });

  it('world3-open: ≥ 15 ★ and level 10 cleared open world 3; level 11 cleared opens 12', () => {
    const s = load('world3-open.json');
    expect(totalStars(s)).toBeGreaterThanOrEqual(15);
    expect(isWorldUnlocked(s, 3)).toBe(true);
    expect(isLevelUnlocked(s, 11)).toBe(true);
    expect(isLevelUnlocked(s, 12)).toBe(true);
  });

  it('full-inventory: 3 of each power-up, every shop row shows MAX', () => {
    const s = load('full-inventory.json');
    expect(Object.values(s.inventory)).toEqual(Array(4).fill(INVENTORY_CAP));
    for (const type of ['bomb', 'laser', 'reroll', 'rotate'] as const) {
      expect(canBuy(s, type)).toBe('max');
    }
  });

  it('rich-empty-inventory: no power-ups, enough ✦ to buy everything', () => {
    const s = load('rich-empty-inventory.json');
    expect(Object.values(s.inventory)).toEqual([0, 0, 0, 0]);
    for (const type of ['bomb', 'laser', 'reroll', 'rotate'] as const) {
      expect(canBuy(s, type)).toBe('ok');
    }
  });

  it('no-stardust: 0 ✦, every purchase is refused for funds', () => {
    const s = load('no-stardust.json');
    expect(s.stardust).toBe(0);
    for (const type of ['bomb', 'laser', 'reroll', 'rotate'] as const) {
      expect(canBuy(s, type)).toBe('funds');
    }
  });

  it('all-45-stars-top10: every level at 3 ★, all rewards claimed, a full top-10', () => {
    const s = load('all-45-stars-top10.json');
    expect(totalStars(s)).toBe(45);
    expect(campaignStars(s.levels)).toBe(MAX_CAMPAIGN_STARS);
    expect(isLevelUnlocked(s, 15)).toBe(true);
    expect(s.rewardsClaimed).toEqual([5, 10, 15]);
    expect(s.endless.highScores).toHaveLength(MAX_HIGH_SCORES);
    const scores = s.endless.highScores.map((h) => h.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });
});
