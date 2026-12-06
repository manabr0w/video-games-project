import { describe, expect, it } from 'vitest';
import {
  SaveService,
  SAVE_KEY,
  CORRUPT_KEY,
  defaultSave,
  validateSave,
  migrate,
  runMigrations,
  parseImport,
  MIGRATIONS,
  SAVE_VERSION,
  type MigrationStep,
  type SaveData,
  type StorageLike,
} from '../../src/services/SaveService';

class MemStorage implements StorageLike {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.has(k) ? (this.map.get(k) as string) : null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

class BrokenStorage implements StorageLike {
  getItem(): string | null {
    throw new Error('SecurityError');
  }
  setItem(): void {
    throw new Error('SecurityError');
  }
  removeItem(): void {
    throw new Error('SecurityError');
  }
}

describe('SaveService (GDD 14.5)', () => {
  it('default profile follows the v1 schema with defaults for future features', () => {
    const d = defaultSave('uk');
    expect(d).toEqual({
      version: 1,
      levels: {},
      stardust: 0,
      inventory: { bomb: 0, laser: 0, reroll: 1, rotate: 1 },
      rewardsClaimed: [],
      endless: { highScores: [] },
      tutorialSeen: [],
      settings: { music: 0.7, sfx: 0.8, lang: 'uk', reduceMotion: false, colorblind: false },
    });
    expect(validateSave(d)).toBe(true);
  });

  it('creates a new profile when nothing is stored', () => {
    const st = new MemStorage();
    const s = new SaveService(st, 'en');
    expect(s.status).toBe('ok');
    expect(s.data.settings.lang).toBe('en');
    expect(s.bestScore).toBe(0);
  });

  it('save → load round-trip', () => {
    const st = new MemStorage();
    const a = new SaveService(st);
    a.addHighScore(1430, '2026-12-20');
    const raw = st.getItem(SAVE_KEY);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw as string).version).toBe(1);
    const b = new SaveService(st);
    expect(b.data.endless.highScores).toEqual([{ score: 1430, date: '2026-12-20' }]);
    expect(b.bestScore).toBe(1430);
    expect((raw as string).length).toBeLessThan(10 * 1024);
  });

  it('keeps a sorted top-10 and returns the place', () => {
    const s = new SaveService(new MemStorage());
    const scores = [100, 500, 300, 900, 50, 700, 200, 800, 400, 600];
    scores.forEach((sc) => s.addHighScore(sc, '2026-12-01'));
    expect(s.data.endless.highScores.map((h) => h.score)).toEqual([
      900, 800, 700, 600, 500, 400, 300, 200, 100, 50,
    ]);
    expect(s.addHighScore(650, '2026-12-02')).toBe(4);
    expect(s.data.endless.highScores).toHaveLength(10);
    expect(s.data.endless.highScores.at(-1)?.score).toBe(100);
    expect(s.addHighScore(10, '2026-12-02')).toBeNull();
    expect(s.addHighScore(1000, '2026-12-02')).toBe(1);
  });

  it('equal scores: the newer one is placed after the older one', () => {
    const s = new SaveService(new MemStorage());
    s.addHighScore(100, '2026-12-01');
    expect(s.addHighScore(100, '2026-12-02')).toBe(2);
  });

  it('uses today as the default date', () => {
    const s = new SaveService(new MemStorage());
    s.addHighScore(5);
    expect(s.data.endless.highScores[0]?.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('corrupt JSON is copied to the :corrupt key and a new profile is created', () => {
    const st = new MemStorage();
    st.setItem(SAVE_KEY, '{not json');
    const s = new SaveService(st);
    expect(s.status).toBe('corrupt');
    expect(st.getItem(CORRUPT_KEY)).toBe('{not json');
    expect(s.data).toEqual(defaultSave('uk'));
  });

  it('JSON that fails validation is treated as corrupt', () => {
    const st = new MemStorage();
    st.setItem(SAVE_KEY, JSON.stringify({ version: 1, stardust: 'lots' }));
    const s = new SaveService(st);
    expect(s.status).toBe('corrupt');
    expect(st.getItem(CORRUPT_KEY)).toContain('lots');
  });

  it('an unknown future version is treated as corrupt', () => {
    const st = new MemStorage();
    st.setItem(SAVE_KEY, JSON.stringify({ ...defaultSave('uk'), version: 99 }));
    expect(new SaveService(st).status).toBe('corrupt');
  });

  it('works in memory when localStorage is unavailable', () => {
    const s = new SaveService(new BrokenStorage());
    expect(s.status).toBe('unavailable');
    expect(s.addHighScore(42, '2026-12-01')).toBe(1);
    expect(s.bestScore).toBe(42);
    expect(s.save()).toBe(false);
  });

  it('works in memory when no storage is given', () => {
    const s = new SaveService(null);
    expect(s.status).toBe('unavailable');
  });

  it('migrate() accepts v1 and rejects garbage', () => {
    expect(migrate(defaultSave('uk'))).toEqual(defaultSave('uk'));
    expect(migrate(null)).toBeNull();
    expect(migrate({ version: 0 })).toBeNull();
    expect(migrate('x')).toBeNull();
  });

  it('validateSave checks nested fields', () => {
    const d = defaultSave('uk');
    expect(validateSave({ ...d, inventory: { bomb: 1 } })).toBe(false);
    expect(validateSave({ ...d, endless: { highScores: [{ score: 'a', date: 1 }] } })).toBe(false);
    expect(validateSave({ ...d, settings: { ...d.settings, lang: 'de' } })).toBe(false);
    expect(validateSave({ ...d, levels: { 1: { stars: 'x' } } })).toBe(false);
    expect(validateSave({ ...d, rewardsClaimed: ['a'] })).toBe(false);
    expect(validateSave({ ...d, tutorialSeen: [1] })).toBe(false);
  });

  it('fills missing optional sections with defaults (forward-compatible v1)', () => {
    const st = new MemStorage();
    st.setItem(
      SAVE_KEY,
      JSON.stringify({ version: 1, endless: { highScores: [{ score: 7, date: '2026-01-01' }] } }),
    );
    const s = new SaveService(st);
    expect(s.status).toBe('ok');
    expect(s.bestScore).toBe(7);
    expect(s.data.inventory).toEqual({ bomb: 0, laser: 0, reroll: 1, rotate: 1 });
  });
});

/** A profile that touches every section (GDD §14.5 example plus extras). */
const richProfile = (): SaveData => ({
  version: 1,
  levels: { '1': { stars: 3, bestScore: 142 }, '2': { stars: 2, bestScore: 61 } },
  stardust: 140,
  inventory: { bomb: 1, laser: 0, reroll: 2, rotate: 1 },
  rewardsClaimed: [5],
  endless: {
    highScores: [
      { score: 1430, date: '2026-12-20' },
      { score: 980, date: '2026-12-21' },
    ],
  },
  tutorialSeen: ['drag', 'clear', 'combo'],
  settings: { music: 0.5, sfx: 0.3, lang: 'en', reduceMotion: true, colorblind: false },
});

describe('SaveService — migration chain (GDD 14.5)', () => {
  const v1 = { version: 1, a: 1 };
  const chain: Record<number, MigrationStep> = {
    1: (d) => ({ ...d, version: 2, b: 2 }),
    2: (d) => ({ ...d, version: 3, c: (d.a as number) + (d.b as number) }),
  };

  it('v1 is current and has no steps', () => {
    expect(SAVE_VERSION).toBe(1);
    expect(MIGRATIONS).toEqual({});
    expect(runMigrations(v1)).toEqual(v1);
  });

  it('runs every step in order up to the target', () => {
    expect(runMigrations(v1, chain, 3)).toEqual({ version: 3, a: 1, b: 2, c: 3 });
    expect(runMigrations({ version: 2, a: 5, b: 1 }, chain, 3)).toEqual({
      version: 3,
      a: 5,
      b: 1,
      c: 6,
    });
  });

  it('data already at the target is returned unchanged', () => {
    const v3 = { version: 3, x: 1 };
    expect(runMigrations(v3, chain, 3)).toBe(v3);
  });

  it('rejects a missing step, a step that skips a version, future and bad versions', () => {
    expect(runMigrations(v1, { 1: chain[1]! }, 3)).toBeNull(); // no 2 → 3
    expect(runMigrations(v1, { 1: (d) => ({ ...d, version: 3 }) }, 3)).toBeNull();
    expect(runMigrations({ version: 4 }, chain, 3)).toBeNull();
    expect(runMigrations({ version: 0 }, chain, 3)).toBeNull();
    expect(runMigrations({ version: 1.5 }, chain, 3)).toBeNull();
    expect(runMigrations({ version: '1' }, chain, 3)).toBeNull();
    expect(runMigrations(null, chain, 3)).toBeNull();
  });

  it('migrate() drops unknown top-level keys', () => {
    expect(migrate({ ...defaultSave('uk'), cheat: true })).toEqual(defaultSave('uk'));
  });
});

describe('SaveService — stricter validation (D-46)', () => {
  const d = defaultSave('uk');
  it.each([
    ['stars above 3', { ...d, levels: { 1: { stars: 4, bestScore: 1 } } }],
    ['fractional stars', { ...d, levels: { 1: { stars: 1.5, bestScore: 1 } } }],
    ['negative best score', { ...d, levels: { 1: { stars: 1, bestScore: -1 } } }],
    ['non-numeric level id', { ...d, levels: { abc: { stars: 1, bestScore: 1 } } }],
    ['level id 0', { ...d, levels: { 0: { stars: 1, bestScore: 1 } } }],
    ['negative stardust', { ...d, stardust: -1 }],
    ['fractional stardust', { ...d, stardust: 1.5 }],
    ['inventory over the cap', { ...d, inventory: { ...d.inventory, bomb: 4 } }],
    ['negative inventory', { ...d, inventory: { ...d.inventory, laser: -1 } }],
    [
      'more than 10 records',
      { ...d, endless: { highScores: Array(11).fill({ score: 1, date: 'x' }) } },
    ],
    ['volume above 1', { ...d, settings: { ...d.settings, music: 1.5 } }],
    ['negative volume', { ...d, settings: { ...d.settings, sfx: -0.1 } }],
  ])('rejects %s', (_name, data) => {
    expect(validateSave(data)).toBe(false);
  });

  it('accepts the GDD example profile', () => {
    expect(validateSave(richProfile())).toBe(true);
  });
});

describe('SaveService — export / import (GDD 14.5, TC-21)', () => {
  it('export → import in another browser gives an identical profile', () => {
    const a = new SaveService(new MemStorage());
    a.data = richProfile();
    const text = a.exportJson();
    expect(JSON.parse(text)).toEqual(richProfile());

    const otherStorage = new MemStorage();
    const b = new SaveService(otherStorage, 'uk');
    expect(b.importJson(text)).toEqual({ ok: true, data: richProfile() });
    expect(b.data).toEqual(a.data);
    // persisted: a reload sees the same profile
    expect(new SaveService(otherStorage).data).toEqual(richProfile());
  });

  it('parseImport reports broken JSON as json', () => {
    expect(parseImport('{"version": 1,')).toEqual({ ok: false, error: 'json' });
    expect(parseImport('')).toEqual({ ok: false, error: 'json' });
  });

  it('parseImport reports an invalid schema as schema', () => {
    expect(parseImport('"text"')).toEqual({ ok: false, error: 'schema' });
    expect(parseImport('[]')).toEqual({ ok: false, error: 'schema' });
    expect(parseImport(JSON.stringify({ ...richProfile(), stardust: 'lots' }))).toEqual({
      ok: false,
      error: 'schema',
    });
  });

  it('parseImport rejects a file from a future version', () => {
    expect(parseImport(JSON.stringify({ ...richProfile(), version: SAVE_VERSION + 1 }))).toEqual({
      ok: false,
      error: 'schema',
    });
  });

  it('parseImport fills missing sections using the given language', () => {
    const r = parseImport('{"version":1}', 'en');
    expect(r).toEqual({ ok: true, data: defaultSave('en') });
  });

  it('an invalid file leaves the current profile and storage unchanged', () => {
    const st = new MemStorage();
    const s = new SaveService(st);
    s.data = richProfile();
    s.save();
    const stored = st.getItem(SAVE_KEY);
    for (const bad of [
      '{broken',
      JSON.stringify({ version: 2 }),
      JSON.stringify({ version: 1, stardust: -5 }),
    ]) {
      expect(s.importJson(bad).ok).toBe(false);
      expect(s.data).toEqual(richProfile());
      expect(st.getItem(SAVE_KEY)).toBe(stored);
    }
  });
});

describe('SaveService — reset (S-14, TC-20)', () => {
  it('resetProgress returns to a new profile but keeps the settings', () => {
    const st = new MemStorage();
    const s = new SaveService(st);
    s.data = richProfile();
    s.resetProgress();
    expect(s.data).toEqual({ ...defaultSave('en'), settings: richProfile().settings });
    expect(s.data.levels).toEqual({});
    expect(s.data.stardust).toBe(0);
    expect(s.data.inventory).toEqual({ bomb: 0, laser: 0, reroll: 1, rotate: 1 });
    expect(new SaveService(st).data).toEqual(s.data);
  });

  it('resetTutorial clears only the seen tutorials', () => {
    const st = new MemStorage();
    const s = new SaveService(st);
    s.data = richProfile();
    s.resetTutorial();
    expect(s.data).toEqual({ ...richProfile(), tutorialSeen: [] });
    expect(new SaveService(st).data.tutorialSeen).toEqual([]);
  });
});
