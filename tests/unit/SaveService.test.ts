import { describe, expect, it } from 'vitest';
import {
  SaveService,
  SAVE_KEY,
  CORRUPT_KEY,
  defaultSave,
  validateSave,
  migrate,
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
