import { INVENTORY_CAP, POWER_UP_TYPES } from '../core/PowerUps';
import type { Inventory } from '../core/types';
import type { Lang } from './I18n';

// Client-side progress storage (GDD §14.5). Only this service touches localStorage.

export const SAVE_KEY = 'block-puzzles:save';
export const CORRUPT_KEY = 'block-puzzles:save:corrupt';
export const SAVE_VERSION = 1;
export const MAX_HIGH_SCORES = 10;
/** File name used by "Export" on S-14 (GDD §14.5). */
export const SAVE_FILE_NAME = 'block-puzzles-save.json';
/** Highest number of stars a level can have. */
const MAX_STARS = 3;

export interface HighScore {
  score: number;
  date: string;
}

export interface Settings {
  music: number;
  sfx: number;
  lang: Lang;
  reduceMotion: boolean;
  colorblind: boolean;
}

export interface SaveData {
  version: 1;
  levels: Record<string, { stars: number; bestScore: number }>;
  stardust: number;
  inventory: Inventory;
  rewardsClaimed: number[];
  endless: { highScores: HighScore[] };
  tutorialSeen: string[];
  settings: Settings;
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type SaveStatus = 'ok' | 'corrupt' | 'unavailable';

/** New-player state (GDD §11): 0 ✦, 1 reroll, 1 rotate; default settings. */
export function defaultSave(lang: Lang = 'uk'): SaveData {
  return {
    version: 1,
    levels: {},
    stardust: 0,
    inventory: { bomb: 0, laser: 0, reroll: 1, rotate: 1 },
    rewardsClaimed: [],
    endless: { highScores: [] },
    tutorialSeen: [],
    settings: { music: 0.7, sfx: 0.8, lang, reduceMotion: false, colorblind: false },
  };
}

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/**
 * Schema v1 (GDD §14.5): checks TYPES only. A profile with a wrong type is corrupt;
 * out-of-range values are fixed by `normalizeSave` instead (D-46).
 */
export function validateSave(x: unknown): x is SaveData {
  if (!isObj(x) || x.version !== SAVE_VERSION) return false;
  if (!isObj(x.levels)) return false;
  for (const lv of Object.values(x.levels)) {
    if (!isObj(lv) || !isNum(lv.stars) || !isNum(lv.bestScore)) return false;
  }
  if (!isNum(x.stardust)) return false;
  const inv = x.inventory;
  if (!isObj(inv) || !POWER_UP_TYPES.every((k) => isNum(inv[k]))) return false;
  if (!Array.isArray(x.rewardsClaimed) || !x.rewardsClaimed.every(isNum)) return false;
  if (!isObj(x.endless) || !Array.isArray(x.endless.highScores)) return false;
  if (
    !x.endless.highScores.every((h) => isObj(h) && isNum(h.score) && typeof h.date === 'string')
  ) {
    return false;
  }
  if (!Array.isArray(x.tutorialSeen) || !x.tutorialSeen.every((s) => typeof s === 'string')) {
    return false;
  }
  const s = x.settings;
  if (!isObj(s)) return false;
  if (!isNum(s.music) || !isNum(s.sfx) || (s.lang !== 'uk' && s.lang !== 'en')) return false;
  if (typeof s.reduceMotion !== 'boolean' || typeof s.colorblind !== 'boolean') return false;
  return true;
}

const clamp = (x: number, min: number, max: number): number => Math.min(max, Math.max(min, x));
/** Whole number ≥ 0. */
const toCount = (x: number): number => Math.max(0, Math.floor(x));

/**
 * Brings the values of a type-valid profile into the ranges the game can produce (D-46):
 * stars 0…3 (whole), best scores / ✦ / record scores ≥ 0 (whole), inventory 0…INVENTORY_CAP,
 * reward ids whole and unique, records sorted by score (stable) and trimmed to 10, volumes 0…1.
 * Returns a new object; the input is not changed.
 */
export function normalizeSave(data: SaveData): SaveData {
  const levels: SaveData['levels'] = {};
  for (const [id, lv] of Object.entries(data.levels)) {
    levels[id] = {
      stars: clamp(Math.floor(lv.stars), 0, MAX_STARS),
      bestScore: toCount(lv.bestScore),
    };
  }
  const inventory = { ...data.inventory };
  for (const k of POWER_UP_TYPES) inventory[k] = clamp(Math.floor(inventory[k]), 0, INVENTORY_CAP);
  const highScores = data.endless.highScores
    .map((h) => ({ score: toCount(h.score), date: h.date }))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_HIGH_SCORES);
  return {
    ...data,
    levels,
    stardust: toCount(data.stardust),
    inventory,
    rewardsClaimed: [...new Set(data.rewardsClaimed.map(toCount))],
    endless: { ...data.endless, highScores },
    tutorialSeen: [...data.tutorialSeen],
    settings: {
      ...data.settings,
      music: clamp(data.settings.music, 0, 1),
      sfx: clamp(data.settings.sfx, 0, 1),
    },
  };
}

/** One migration step: data of version N in, data of version N + 1 out. */
export type MigrationStep = (data: Record<string, unknown>) => Record<string, unknown>;

/**
 * Migration chain, keyed by the version a step upgrades FROM (`MIGRATIONS[1]` would be
 * migrate_v1_to_v2). v1 is the first version, so the chain is empty for now.
 */
export const MIGRATIONS: Readonly<Record<number, MigrationStep>> = {};

/**
 * Runs `raw` through the chain up to `target`. Returns null when the version is not a
 * positive integer, is newer than `target` (a file from a future build) or a step is missing.
 * Each step must set `version` to N + 1.
 */
export function runMigrations(
  raw: unknown,
  migrations: Readonly<Record<number, MigrationStep>> = MIGRATIONS,
  target: number = SAVE_VERSION,
): Record<string, unknown> | null {
  if (!isObj(raw) || !Number.isInteger(raw.version)) return null;
  let data: Record<string, unknown> = raw;
  let version = data.version as number;
  if (version < 1 || version > target) return null;
  while (version < target) {
    const step = migrations[version];
    if (!step) return null;
    data = step(data);
    if (data.version !== version + 1) return null;
    version++;
  }
  return data;
}

/**
 * Brings raw data to the current version through the migration chain, then fills missing
 * v1 sections with defaults. Returns null for data that cannot be used.
 */
export function migrate(raw: unknown, lang: Lang = 'uk'): SaveData | null {
  const current = runMigrations(raw);
  if (current === null) return null;
  return fillDefaults(current, lang);
}

export type ParseError = 'json' | 'schema';
export type ParseResult = { ok: true; data: SaveData } | { ok: false; error: ParseError };

/**
 * Parses an exported save file (GDD §14.5 "Імпортувати"): 'json' when the text is not JSON,
 * 'schema' when it is not a valid profile (including versions newer than SAVE_VERSION).
 */
export function parseImport(text: string, lang: Lang = 'uk'): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'json' };
  }
  const data = migrate(raw, lang);
  return data ? { ok: true, data } : { ok: false, error: 'schema' };
}

/** Fills missing v1 sections with defaults and drops unknown top-level keys. */
function fillDefaults(raw: Record<string, unknown>, lang: Lang): SaveData | null {
  const d = defaultSave(lang);
  const merged = {
    version: raw.version,
    levels: 'levels' in raw ? raw.levels : d.levels,
    stardust: 'stardust' in raw ? raw.stardust : d.stardust,
    rewardsClaimed: 'rewardsClaimed' in raw ? raw.rewardsClaimed : d.rewardsClaimed,
    tutorialSeen: 'tutorialSeen' in raw ? raw.tutorialSeen : d.tutorialSeen,
    inventory: { ...d.inventory, ...(isObj(raw.inventory) ? raw.inventory : {}) },
    endless: { ...d.endless, ...(isObj(raw.endless) ? raw.endless : {}) },
    settings: { ...d.settings, ...(isObj(raw.settings) ? raw.settings : {}) },
  };
  return validateSave(merged) ? normalizeSave(merged) : null;
}

function today(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export class SaveService {
  status: SaveStatus = 'ok';
  data: SaveData;
  private readonly storage: StorageLike | null;

  /** @param storage localStorage (or a stub); null = storage unavailable. */
  constructor(storage: StorageLike | null, lang: Lang = 'uk') {
    this.storage = storage;
    this.data = defaultSave(lang);
    this.load(lang);
  }

  /** Returns window.localStorage, or null when it is unavailable (private mode, blocked cookies). */
  static browserStorage(): StorageLike | null {
    try {
      const ls = window.localStorage;
      const probe = '__bp_probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return ls;
    } catch {
      return null;
    }
  }

  private load(lang: Lang): void {
    if (!this.storage) {
      this.status = 'unavailable';
      return;
    }
    let raw: string | null;
    try {
      raw = this.storage.getItem(SAVE_KEY);
    } catch {
      this.status = 'unavailable';
      return;
    }
    if (raw === null) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = undefined;
    }
    const migrated = migrate(parsed, lang);
    if (migrated) {
      this.data = migrated;
      return;
    }
    this.status = 'corrupt';
    try {
      this.storage.setItem(CORRUPT_KEY, raw);
      this.save();
    } catch {
      /* v8 ignore next */
      this.status = 'unavailable';
    }
  }

  // ---- Export / import / reset (S-14, GDD §14.5) ----

  /** The profile as pretty-printed JSON, for block-puzzles-save.json. */
  exportJson(): string {
    return JSON.stringify(this.data, null, 2);
  }

  /**
   * Replaces the profile with an exported file and saves it. An invalid file leaves the
   * current profile unchanged. Confirmation (S-16) is the caller's job: use `parseImport`
   * first to validate without changing anything.
   */
  importJson(text: string): ParseResult {
    const result = parseImport(text, this.data.settings.lang);
    if (result.ok) {
      this.data = result.data;
      this.save();
    }
    return result;
  }

  /**
   * «Скинути прогрес» (TC-20): back to the new-player profile — levels, stars, ✦, inventory,
   * rewards, records and seen tutorials — but the settings are kept. Saves.
   */
  resetProgress(): void {
    const settings = { ...this.data.settings };
    this.data = { ...defaultSave(settings.lang), settings };
    this.save();
  }

  /** «Скинути навчання»: tutorial hints are shown again. Saves. */
  resetTutorial(): void {
    this.data.tutorialSeen = [];
    this.save();
  }

  /** Writes the profile. Returns false when storage is unavailable. */
  save(): boolean {
    if (!this.storage || this.status === 'unavailable') return false;
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(this.data));
      return true;
    } catch {
      /* v8 ignore next */
      return false;
    }
  }

  get bestScore(): number {
    return this.data.endless.highScores[0]?.score ?? 0;
  }

  /**
   * Adds an endless-mode result to the top-10 (sorted by score, newer after older on ties)
   * and saves. Returns the 1-based place, or null when it did not make the top-10.
   */
  addHighScore(score: number, date: string = today()): number | null {
    const list = this.data.endless.highScores;
    let idx = list.findIndex((h) => h.score < score);
    if (idx === -1) idx = list.length;
    if (idx >= MAX_HIGH_SCORES) return null;
    list.splice(idx, 0, { score, date });
    list.length = Math.min(list.length, MAX_HIGH_SCORES);
    this.save();
    return idx + 1;
  }
}
