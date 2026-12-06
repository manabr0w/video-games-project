import { describe, expect, it } from 'vitest';
import { INVENTORY_CAP, POWER_UP_PRICES } from '../../src/core/PowerUps';
import {
  addStardust,
  awardEndless,
  buyPowerUp,
  CAMPAIGN_LEVELS,
  canBuy,
  completeLevel,
  endlessStardust,
  grantPowerUp,
  isLevelCleared,
  isLevelUnlocked,
  isWorldUnlocked,
  starsForMovesLeft,
  storeSessionInventory,
  totalStars,
  worldOfLevel,
} from '../../src/services/Economy';
import { defaultSave, type SaveData } from '../../src/services/SaveService';

/** Profile with the given levels cleared: { id: stars }. */
const withLevels = (levels: Record<number, number>): SaveData => {
  const s = defaultSave('uk');
  for (const [id, stars] of Object.entries(levels)) s.levels[id] = { stars, bestScore: 100 };
  return s;
};

describe('Economy — inventory and Stardust (GDD §9, §11)', () => {
  it('grantPowerUp adds up to the cap and converts the rest into +10 ✦ each', () => {
    const s = defaultSave('uk'); // reroll 1
    expect(grantPowerUp(s, 'reroll', 4)).toEqual({ added: 2, converted: 2, stardust: 20 });
    expect(s.inventory.reroll).toBe(INVENTORY_CAP);
    expect(s.stardust).toBe(20);
  });

  it('grantPowerUp defaults to one and ignores zero or negative counts', () => {
    const s = defaultSave('uk');
    expect(grantPowerUp(s, 'bomb')).toEqual({ added: 1, converted: 0, stardust: 0 });
    expect(grantPowerUp(s, 'bomb', 0)).toEqual({ added: 0, converted: 0, stardust: 0 });
    expect(grantPowerUp(s, 'bomb', -3)).toEqual({ added: 0, converted: 0, stardust: 0 });
    expect(s.inventory.bomb).toBe(1);
  });

  it('grantPowerUp at the cap converts everything', () => {
    const s = defaultSave('uk');
    s.inventory.laser = 3;
    expect(grantPowerUp(s, 'laser', 1)).toEqual({ added: 0, converted: 1, stardust: 10 });
    expect(s.inventory.laser).toBe(3);
  });

  it('addStardust adds whole non-negative amounts only', () => {
    const s = defaultSave('uk');
    addStardust(s, 10);
    addStardust(s, -5);
    addStardust(s, 2.7);
    expect(s.stardust).toBe(12);
  });

  it('canBuy: ok / max (checked first) / funds', () => {
    const s = defaultSave('uk');
    expect(canBuy(s, 'bomb')).toBe('funds');
    s.stardust = 60;
    expect(canBuy(s, 'bomb')).toBe('ok');
    s.stardust = 59;
    expect(canBuy(s, 'bomb')).toBe('funds');
    s.inventory.bomb = 3;
    s.stardust = 0;
    expect(canBuy(s, 'bomb')).toBe('max');
  });

  it('buyPowerUp spends the price; a refused purchase changes nothing', () => {
    const s = defaultSave('uk');
    s.stardust = 200;
    for (const type of ['bomb', 'laser', 'reroll', 'rotate'] as const) {
      const before = s.stardust;
      const count = s.inventory[type];
      expect(buyPowerUp(s, type)).toBe('ok');
      expect(s.stardust).toBe(before - POWER_UP_PRICES[type]);
      expect(s.inventory[type]).toBe(count + 1);
    }
    expect(s.stardust).toBe(200 - 60 - 50 - 30 - 30);
    s.inventory.reroll = 3;
    expect(buyPowerUp(s, 'reroll')).toBe('max');
    expect(buyPowerUp(s, 'bomb')).toBe('funds');
    expect(s.stardust).toBe(30);
    expect(s.inventory).toEqual({ bomb: 1, laser: 1, reroll: 3, rotate: 2 });
  });

  it('storeSessionInventory writes the session copy back, clamped; null changes nothing', () => {
    const s = defaultSave('uk');
    storeSessionInventory(s, { bomb: 2, laser: 0, reroll: 5, rotate: -1 });
    expect(s.inventory).toEqual({ bomb: 2, laser: 0, reroll: 3, rotate: 0 });
    storeSessionInventory(s, null);
    expect(s.inventory).toEqual({ bomb: 2, laser: 0, reroll: 3, rotate: 0 });
  });
});

describe('Economy — endless mode (GDD §10.4)', () => {
  it('1 ✦ per full 50 points, capped at 50', () => {
    expect(endlessStardust(0)).toBe(0);
    expect(endlessStardust(-10)).toBe(0);
    expect(endlessStardust(NaN)).toBe(0);
    expect(endlessStardust(49)).toBe(0);
    expect(endlessStardust(50)).toBe(1);
    expect(endlessStardust(1430)).toBe(28);
    expect(endlessStardust(2500)).toBe(50);
    expect(endlessStardust(99_999)).toBe(50);
  });

  it('awardEndless adds the amount to the profile', () => {
    const s = defaultSave('uk');
    expect(awardEndless(s, 1430)).toBe(28);
    expect(awardEndless(s, 10_000)).toBe(50);
    expect(s.stardust).toBe(78);
  });
});

describe('Economy — campaign (GDD §10.1, §11)', () => {
  it('starsForMovesLeft counts the thresholds reached', () => {
    const t = [0, 8, 14] as const;
    expect(starsForMovesLeft(0, t)).toBe(1);
    expect(starsForMovesLeft(7, t)).toBe(1);
    expect(starsForMovesLeft(8, t)).toBe(2);
    expect(starsForMovesLeft(14, t)).toBe(3);
    expect(starsForMovesLeft(30, t)).toBe(3);
    expect(starsForMovesLeft(-1, t)).toBe(0);
  });

  it('first clear: +20 ✦ per star, best stars and score stored', () => {
    const s = defaultSave('uk');
    const r = completeLevel(s, 1, 2, 142, null);
    expect(r).toMatchObject({ newStars: 2, stardust: 40, rewardGranted: false });
    expect(s.levels['1']).toEqual({ stars: 2, bestScore: 142 });
    expect(s.stardust).toBe(40);
  });

  it('replay with a new star pays only for the new star', () => {
    const s = defaultSave('uk');
    completeLevel(s, 1, 2, 142, null);
    const r = completeLevel(s, 1, 3, 100, null);
    expect(r.newStars).toBe(1);
    expect(r.stardust).toBe(20);
    expect(s.levels['1']).toEqual({ stars: 3, bestScore: 142 });
    expect(s.stardust).toBe(60);
  });

  it('replay without new stars gives +5 ✦ and keeps the best result', () => {
    const s = defaultSave('uk');
    completeLevel(s, 1, 3, 142, null);
    const r = completeLevel(s, 1, 1, 200, null);
    expect(r).toMatchObject({ newStars: 0, stardust: 5, best: { stars: 3, bestScore: 200 } });
    expect(s.levels['1']).toEqual({ stars: 3, bestScore: 200 });
    expect(s.stardust).toBe(60 + 5);
  });

  it('stars are clamped to 0…3', () => {
    const s = defaultSave('uk');
    expect(completeLevel(s, 2, 7, 10, null).newStars).toBe(3);
    expect(s.levels['2']!.stars).toBe(3);
    expect(completeLevel(s, 3, NaN, -5, null)).toMatchObject({
      newStars: 0,
      best: { stars: 0, bestScore: 0 },
    });
  });

  it('first-clear reward is granted once and tracked in rewardsClaimed', () => {
    const s = defaultSave('uk');
    const reward = { bomb: 1, laser: 1 };
    const r1 = completeLevel(s, 5, 1, 50, reward);
    expect(r1.rewardGranted).toBe(true);
    expect(s.inventory).toMatchObject({ bomb: 1, laser: 1 });
    expect(s.rewardsClaimed).toEqual([5]);
    const r2 = completeLevel(s, 5, 3, 60, reward);
    expect(r2.rewardGranted).toBe(false);
    expect(s.inventory).toMatchObject({ bomb: 1, laser: 1 });
    expect(s.rewardsClaimed).toEqual([5]);
  });

  it('reward power-ups over the cap are converted into ✦', () => {
    const s = defaultSave('uk');
    s.inventory.reroll = 3;
    s.inventory.bomb = 2;
    const r = completeLevel(s, 10, 1, 50, { reroll: 2, bomb: 1, laser: 0 });
    expect(r.rewardConverted).toBe(2);
    expect(r.stardust).toBe(20 + 20);
    expect(s.inventory).toMatchObject({ reroll: 3, bomb: 3, laser: 0 });
    expect(s.stardust).toBe(40);
  });

  it('totalStars sums campaign levels only, each clamped', () => {
    const s = withLevels({ 1: 3, 2: 2, 15: 1, 16: 3, 20: 3 });
    expect(totalStars(s)).toBe(6);
    s.levels['3'] = { stars: 9, bestScore: 0 };
    expect(totalStars(s)).toBe(9);
    expect(CAMPAIGN_LEVELS).toBe(15);
  });

  it('worldOfLevel maps 5 levels per world', () => {
    expect([1, 5, 6, 10, 11, 15].map(worldOfLevel)).toEqual([1, 1, 2, 2, 3, 3]);
  });

  it('world 2 opens with level 5 cleared and 5 stars, not with 4 (TC-17)', () => {
    const four = withLevels({ 1: 1, 2: 1, 3: 1, 4: 0, 5: 1 });
    expect(totalStars(four)).toBe(4);
    expect(isWorldUnlocked(four, 2)).toBe(false);
    expect(isLevelUnlocked(four, 6)).toBe(false);
    const five = withLevels({ 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 });
    expect(isWorldUnlocked(five, 2)).toBe(true);
    expect(isLevelUnlocked(five, 6)).toBe(true);
  });

  it('enough stars without the last level of the world is not enough', () => {
    const s = withLevels({ 1: 3, 2: 3, 3: 3, 4: 3 });
    expect(isWorldUnlocked(s, 2)).toBe(false);
  });

  it('world 3 needs level 10 cleared and 15 stars', () => {
    const s = withLevels({ 1: 3, 2: 3, 3: 3, 4: 3, 5: 1, 6: 1, 7: 1, 8: 1, 9: 1 });
    expect(isWorldUnlocked(s, 3)).toBe(false); // level 10 not cleared
    s.levels['10'] = { stars: 1, bestScore: 1 };
    expect(totalStars(s)).toBe(18);
    expect(isWorldUnlocked(s, 3)).toBe(true);
    const short = withLevels({ 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 1, 10: 1 });
    expect(isWorldUnlocked(short, 3)).toBe(false); // 10 < 15 stars
  });

  it('world 1 is always open; world 4 and invalid worlds do not exist (D-31)', () => {
    const all = withLevels(Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, 3])));
    expect(isWorldUnlocked(defaultSave('uk'), 1)).toBe(true);
    expect(isWorldUnlocked(all, 4)).toBe(false);
    expect(isWorldUnlocked(all, 0)).toBe(false);
    expect(isWorldUnlocked(all, 1.5)).toBe(false);
  });

  it('levels open one after another', () => {
    const s = withLevels({ 1: 2, 2: 1 });
    expect(isLevelUnlocked(s, 1)).toBe(true);
    expect(isLevelUnlocked(s, 3)).toBe(true);
    expect(isLevelUnlocked(s, 4)).toBe(false);
    expect(isLevelUnlocked(defaultSave('uk'), 1)).toBe(true);
    expect(isLevelUnlocked(defaultSave('uk'), 2)).toBe(false);
    expect(isLevelUnlocked(s, 0)).toBe(false);
    expect(isLevelUnlocked(s, 16)).toBe(false);
    expect(isLevelUnlocked(s, 2.5)).toBe(false);
  });

  it('a level with 0 stars does not count as cleared', () => {
    const s = withLevels({ 1: 0 });
    expect(isLevelCleared(s, 1)).toBe(false);
    expect(isLevelUnlocked(s, 2)).toBe(false);
  });
});
