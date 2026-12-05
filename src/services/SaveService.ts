import type { Inventory } from '../core/types';
import type { Lang } from './I18n';

// Client-side progress storage (GDD §14.5). Only this service touches localStorage.

export const SAVE_KEY = 'block-puzzles:save';
export const CORRUPT_KEY = 'block-puzzles:save:corrupt';
export const SAVE_VERSION = 1;
export const MAX_HIGH_SCORES = 10;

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

export function validateSave(x: unknown): x is SaveData {
  if (!isObj(x) || x.version !== SAVE_VERSION) return false;
  if (!isObj(x.levels)) return false;
  for (const lv of Object.values(x.levels)) {
    if (!isObj(lv) || !isNum(lv.stars) || !isNum(lv.bestScore)) return false;
  }
  if (!isNum(x.stardust)) return false;
  const inv = x.inventory;
  if (!isObj(inv) || !['bomb', 'laser', 'reroll', 'rotate'].every((k) => isNum(inv[k]))) {
    return false;
  }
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

/**
 * Brings raw data to the current version. v1 is the first version, so there are no
 * migration steps yet (migrate_v1_to_v2 etc. will be added here). Missing v1 sections
 * are filled with defaults. Returns null for data that cannot be used.
 */
export function migrate(raw: unknown, lang: Lang = 'uk'): SaveData | null {
  if (!isObj(raw) || raw.version !== SAVE_VERSION) return null;
  const d = defaultSave(lang);
  const merged = {
    ...d,
    ...raw,
    inventory: { ...d.inventory, ...(isObj(raw.inventory) ? raw.inventory : {}) },
    endless: { ...d.endless, ...(isObj(raw.endless) ? raw.endless : {}) },
    settings: { ...d.settings, ...(isObj(raw.settings) ? raw.settings : {}) },
  };
  return validateSave(merged) ? merged : null;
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
