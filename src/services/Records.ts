import type { HighScore, SaveData } from './SaveService';
import { MAX_HIGH_SCORES } from './SaveService';

/** 15 levels × 3 stars: worlds 1–3 after the scope cut (D-31, D-47). */
export const MAX_CAMPAIGN_STARS = 45;

export interface RecordRow {
  place: number;
  score: number;
  /** DD.MM.YYYY */
  date: string;
  top3: boolean;
  /** The player's most recent result (S-13). */
  highlighted: boolean;
}

/** '2026-12-20' → '20.12.2026'; anything else is returned unchanged. */
export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
}

/** Rows of the top-10 table; `lastPlace` (1-based) marks the latest result. */
export function recordRows(
  scores: ReadonlyArray<HighScore>,
  lastPlace: number | null,
): RecordRow[] {
  return scores.slice(0, MAX_HIGH_SCORES).map((h, i) => ({
    place: i + 1,
    score: h.score,
    date: formatDate(h.date),
    top3: i < 3,
    highlighted: lastPlace === i + 1,
  }));
}

export function campaignStars(levels: SaveData['levels']): number {
  const sum = Object.values(levels).reduce((a, l) => a + l.stars, 0);
  return Math.min(sum, MAX_CAMPAIGN_STARS);
}
