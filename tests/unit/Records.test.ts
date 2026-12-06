import { describe, expect, it } from 'vitest';
import {
  formatDate,
  recordRows,
  campaignStars,
  MAX_CAMPAIGN_STARS,
} from '../../src/services/Records';

describe('Records screen model (GDD S-13)', () => {
  it('formats ISO dates as DD.MM.YYYY', () => {
    expect(formatDate('2026-12-20')).toBe('20.12.2026');
    expect(formatDate('2027-01-05')).toBe('05.01.2027');
    expect(formatDate('garbage')).toBe('garbage');
  });

  it('builds numbered rows; top-3 are marked', () => {
    const rows = recordRows(
      [
        { score: 1430, date: '2026-12-20' },
        { score: 1205, date: '2026-12-19' },
        { score: 980, date: '2026-12-22' },
        { score: 862, date: '2026-12-18' },
      ],
      null,
    );
    expect(rows.map((r) => r.place)).toEqual([1, 2, 3, 4]);
    expect(rows.map((r) => r.top3)).toEqual([true, true, true, false]);
    expect(rows[0]).toMatchObject({ score: 1430, date: '20.12.2026', highlighted: false });
  });

  it('highlights the last result by its place', () => {
    const rows = recordRows(
      [
        { score: 30, date: '2026-12-01' },
        { score: 20, date: '2026-12-01' },
      ],
      2,
    );
    expect(rows.map((r) => r.highlighted)).toEqual([false, true]);
  });

  it('never returns more than 10 rows', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ score: 100 - i, date: '2026-12-01' }));
    expect(recordRows(many, 11)).toHaveLength(10);
    expect(recordRows(many, 11).some((r) => r.highlighted)).toBe(false);
  });

  it('sums campaign stars and caps them at 45 (15 levels, D-47)', () => {
    expect(MAX_CAMPAIGN_STARS).toBe(45);
    expect(campaignStars({})).toBe(0);
    expect(
      campaignStars({ '1': { stars: 3, bestScore: 1 }, '2': { stars: 2, bestScore: 1 } }),
    ).toBe(5);
    const all: Record<string, { stars: number; bestScore: number }> = {};
    for (let i = 1; i <= 25; i++) all[String(i)] = { stars: 3, bestScore: 0 };
    expect(campaignStars(all)).toBe(45);
  });
});
