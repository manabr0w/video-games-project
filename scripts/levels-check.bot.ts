// `npm run levels:check`: plays every campaign level with the greedy bot and prints a table.
// No assertions: the results are for balancing, they never fail a build.
import { it } from 'vitest';
import { LEVELS } from '../src/data/levels';

/** Extra seeds per level for the sweep columns: how much the result depends on the pieces. */
const SWEEP = 6;
import { playLevel } from './levelBot';

/** Plain-text table with right-aligned numbers. */
function table(rows: ReadonlyArray<Record<string, string | number>>): string {
  const keys = Object.keys(rows[0] ?? {});
  const width = keys.map((k) => Math.max(k.length, ...rows.map((r) => String(r[k]).length)));
  const line = (cells: string[]) =>
    '| ' + cells.map((c, i) => c.padEnd(width[i]!)).join(' | ') + ' |';
  return [
    line(keys),
    '| ' + width.map((w) => '-'.repeat(w)).join(' | ') + ' |',
    ...rows.map((r) => line(keys.map((k) => String(r[k])))),
  ].join('\n');
}

/** The same layout with other seeds: wins and average moves left when won. */
function sweep(level: (typeof LEVELS)[number]): Record<string, string> {
  const runs = Array.from({ length: SWEEP }, (_, k) =>
    playLevel({ ...level, seed: (level.seed + (k + 1) * 7919) >>> 0 }),
  );
  const wins = runs.filter((r) => r.won);
  const avg = wins.length ? wins.reduce((a, r) => a + r.movesLeft, 0) / wins.length : 0;
  return { ['other seeds won']: `${wins.length}/${SWEEP}`, ['avg left']: avg.toFixed(1) };
}

it('greedy bot plays every campaign level', () => {
  const rows = LEVELS.map((level) => {
    const r = playLevel(level);
    return {
      level: r.id,
      goal: level.goals.map((g) => `${g.type} ${g.target ?? 'all'}`).join(' + '),
      progress: r.goals,
      won: r.won ? 'yes' : `no (${r.reason})`,
      'moves used': r.movesUsed,
      'moves left': r.movesLeft,
      limit: level.moves,
      stars: r.stars,
      thresholds: level.stars.join('/'),
      score: r.score,
      'start PU used': r.powerUpsUsed,
      ...sweep(level),
    };
  });
  process.stdout.write(`\n${table(rows)}\n\n`);
});
