// Stardust (✦), power-up inventory and campaign progress (GDD §9, §10.1, §11).
// Pure functions over SaveData: they change `save` in place and never write to storage —
// the caller persists with SaveService.save().
import {
  INVENTORY_CAP,
  OVERFLOW_STARDUST,
  POWER_UP_PRICES,
  POWER_UP_TYPES,
} from '../core/PowerUps';
import type { Inventory, PowerUpType } from '../core/types';
import type { SaveData } from './SaveService';

/** Campaign size after the scope cut (D-31): worlds 1–3, 5 levels each. */
export const LEVELS_PER_WORLD = 5;
export const CAMPAIGN_WORLDS = 3;
export const CAMPAIGN_LEVELS = LEVELS_PER_WORLD * CAMPAIGN_WORLDS;
export const MAX_LEVEL_STARS = 3;

/** Stars needed to open world N (GDD §10.1: 5 / 15 / 25 for worlds 2 / 3 / 4). */
export const WORLD_STAR_REQUIREMENTS: Readonly<Record<number, number>> = { 2: 5, 3: 15, 4: 25 };

/** GDD §11. */
export const STARDUST_PER_NEW_STAR = 20;
export const STARDUST_REPLAY = 5;
export const ENDLESS_POINTS_PER_STARDUST = 50;
export const ENDLESS_MAX_STARDUST = 50;

// ---- Inventory and Stardust ----

export interface GrantResult {
  /** Power-ups that went into the inventory. */
  added: number;
  /** Power-ups over INVENTORY_CAP, each converted into OVERFLOW_STARDUST. */
  converted: number;
  /** Stardust added by the conversion. */
  stardust: number;
}

/** Adds `count` power-ups up to INVENTORY_CAP; each one over the cap becomes +10 ✦ (GDD §9). */
export function grantPowerUp(save: SaveData, type: PowerUpType, count = 1): GrantResult {
  const n = Math.max(0, Math.floor(count));
  const room = Math.max(0, INVENTORY_CAP - save.inventory[type]);
  const added = Math.min(n, room);
  const converted = n - added;
  save.inventory[type] += added;
  const stardust = converted * OVERFLOW_STARDUST;
  save.stardust += stardust;
  return { added, converted, stardust };
}

/** Adds Stardust, e.g. for an energy reward reported with `converted: true`. */
export function addStardust(save: SaveData, amount: number): void {
  save.stardust += Math.max(0, Math.floor(amount));
}

export type BuyCheck = 'ok' | 'max' | 'funds';

/** 'max' when the inventory is at the cap (checked first), 'funds' when ✦ are short. */
export function canBuy(save: SaveData, type: PowerUpType): BuyCheck {
  if (save.inventory[type] >= INVENTORY_CAP) return 'max';
  if (save.stardust < POWER_UP_PRICES[type]) return 'funds';
  return 'ok';
}

/** Buys one power-up for POWER_UP_PRICES[type] ✦. Nothing changes unless the result is 'ok'. */
export function buyPowerUp(save: SaveData, type: PowerUpType): BuyCheck {
  const check = canBuy(save, type);
  if (check !== 'ok') return check;
  save.stardust -= POWER_UP_PRICES[type];
  save.inventory[type]++;
  return 'ok';
}

/**
 * Writes a session's inventory back to the save (the session keeps a copy, D-33).
 * `null` (power-ups off) leaves the save unchanged. Counts are clamped to 0…INVENTORY_CAP.
 */
export function storeSessionInventory(save: SaveData, inventory: Inventory | null): void {
  if (inventory === null) return;
  for (const type of POWER_UP_TYPES) {
    save.inventory[type] = Math.min(INVENTORY_CAP, Math.max(0, Math.floor(inventory[type])));
  }
}

// ---- Endless mode ----

/** 1 ✦ per full 50 points, at most 50 ✦ per run (GDD §10.4, §11). */
export function endlessStardust(score: number): number {
  if (!(score > 0)) return 0;
  return Math.min(Math.floor(score / ENDLESS_POINTS_PER_STARDUST), ENDLESS_MAX_STARDUST);
}

/** Adds the end-of-run Stardust and returns it. */
export function awardEndless(save: SaveData, score: number): number {
  const amount = endlessStardust(score);
  save.stardust += amount;
  return amount;
}

// ---- Campaign ----

/**
 * Stars for a won level: how many thresholds `movesLeft` reaches (GDD §10.1).
 * The first threshold is 0, so a win always gives at least 1 star.
 */
export function starsForMovesLeft(
  movesLeft: number,
  thresholds: readonly [number, number, number],
): number {
  return thresholds.filter((t) => movesLeft >= t).length;
}

export interface LevelCompletion {
  /** Stars earned for the first time on this run. */
  newStars: number;
  /** Total ✦ added: new stars or replay, plus converted reward power-ups. */
  stardust: number;
  /** The first-clear reward was granted on this run. */
  rewardGranted: boolean;
  /** Reward power-ups over the cap, already included in `stardust`. */
  rewardConverted: number;
  /** Best stars / score for the level after this run. */
  best: { stars: number; bestScore: number };
}

/**
 * Records a won level (GDD §10.1, §11): +20 ✦ per newly earned star, or +5 ✦ when the run
 * earned no new star; best stars and best score are kept; the level's first-clear reward
 * is granted once (tracked in `rewardsClaimed`).
 */
export function completeLevel(
  save: SaveData,
  id: number,
  stars: number,
  score: number,
  reward: Partial<Record<PowerUpType, number>> | null,
): LevelCompletion {
  const earned = clampStars(stars);
  const prev = save.levels[String(id)];
  const prevStars = prev ? clampStars(prev.stars) : 0;
  const newStars = Math.max(0, earned - prevStars);
  let stardust = newStars > 0 ? newStars * STARDUST_PER_NEW_STAR : STARDUST_REPLAY;
  save.stardust += stardust;
  const best = {
    stars: Math.max(prevStars, earned),
    bestScore: Math.max(prev?.bestScore ?? 0, Math.max(0, score)),
  };
  save.levels[String(id)] = best;

  let rewardGranted = false;
  let rewardConverted = 0;
  if (reward && !save.rewardsClaimed.includes(id)) {
    for (const type of POWER_UP_TYPES) {
      const count = reward[type] ?? 0;
      if (count <= 0) continue;
      const g = grantPowerUp(save, type, count);
      rewardConverted += g.converted;
      stardust += g.stardust;
    }
    save.rewardsClaimed.push(id);
    rewardGranted = true;
  }
  return { newStars, stardust, rewardGranted, rewardConverted, best };
}

const clampStars = (n: number): number =>
  Math.min(MAX_LEVEL_STARS, Math.max(0, Math.floor(Number.isFinite(n) ? n : 0)));

/** A level counts as cleared when it has at least 1 star. */
export function isLevelCleared(save: SaveData, id: number): boolean {
  return clampStars(save.levels[String(id)]?.stars ?? 0) >= 1;
}

/** Sum of stars over campaign levels 1…CAMPAIGN_LEVELS (each clamped to 0…3). */
export function totalStars(save: SaveData): number {
  let sum = 0;
  for (let id = 1; id <= CAMPAIGN_LEVELS; id++)
    sum += clampStars(save.levels[String(id)]?.stars ?? 0);
  return sum;
}

/** World of a level id: levels 1–5 → 1, 6–10 → 2, … */
export function worldOfLevel(id: number): number {
  return Math.floor((id - 1) / LEVELS_PER_WORLD) + 1;
}

/**
 * World 1 is always open. World N+1 opens when level 5N is cleared and the player has
 * WORLD_STAR_REQUIREMENTS[N+1] stars (GDD §10.1). Worlds after CAMPAIGN_WORLDS do not exist.
 */
export function isWorldUnlocked(save: SaveData, world: number): boolean {
  if (!Number.isInteger(world) || world < 1 || world > CAMPAIGN_WORLDS) return false;
  if (world === 1) return true;
  const need = WORLD_STAR_REQUIREMENTS[world] ?? Infinity;
  return isLevelCleared(save, (world - 1) * LEVELS_PER_WORLD) && totalStars(save) >= need;
}

/** Levels open one after another; the first level of a world also needs the world open. */
export function isLevelUnlocked(save: SaveData, id: number): boolean {
  if (!Number.isInteger(id) || id < 1 || id > CAMPAIGN_LEVELS) return false;
  if (!isWorldUnlocked(save, worldOfLevel(id))) return false;
  return id === 1 || isLevelCleared(save, id - 1);
}
