import type { Page } from '@playwright/test';
import {
  test,
  expect,
  openGame,
  dragPiece,
  setTray,
  setBoard,
  emptyBoard,
  waitFor,
  waitScene,
  waitIdle,
  clickButton,
} from './helpers';

const checker = () =>
  Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => ((r + c) % 2 ? 1 : 0)));

/** Scores 11 points (one line), then ends the run: total 12. */
async function playScoringRun(page: Page): Promise<void> {
  const m = emptyBoard();
  for (let c = 0; c < 7; c++) m[0]![c] = 1;
  m[5]![5] = 1; // no Perfect Clear
  await setBoard(page, m);
  await setTray(page, ['dot_0', 'o3_0', 'o3_0']);
  await dragPiece(page, 0, 0, 7);
  await waitFor(page, (s) => s.moves === 1, 'scoring move');
  await waitIdle(page);
  await endRun(page);
}

/** Ends the current run with one 1x1 move on a checkerboard. */
async function endRun(page: Page): Promise<void> {
  await setBoard(page, checker());
  await setTray(page, ['dot_0', 'o2_0', 'i2_0']);
  await dragPiece(page, 0, 0, 0);
  await waitScene(page, 'GameOver');
  await waitFor(page, (s) => s.settled, 'window open');
}

test.describe('TC-06 · Рекорд у нескінченному режимі та перезавантаження', () => {
  test('the record survives a page reload and is listed in the top-10', async ({ page }) => {
    // Two full runs (each with the Game Over animation) plus a reload: ~90 page round-trips.
    // On the CI runner each round-trip takes ~0.3 s with the 1280x800 canvas, so the default
    // 30 s budget ran out right before the second Game Over.
    test.setTimeout(90_000);
    await openGame(page, 606);
    await playScoringRun(page);
    const over = await waitFor(page, (s) => s.gameOverResult !== null, 'result');
    expect(over.gameOverResult).toMatchObject({ score: 12, best: 12, place: 1 });
    expect(over.record).toBe(12);

    // A weaker second run lands on place 2.
    await clickButton(page, 'again');
    await waitIdle(page);
    await endRun(page);
    const second = await waitFor(page, (s) => s.gameOverResult !== null, 'result 2');
    expect(second.gameOverResult).toMatchObject({ score: 1, best: 12, place: 2 });

    await page.reload();
    await openGame(page, 606);
    const s = await waitIdle(page);
    expect(s.record).toBe(12);
    expect(s.highScores.map((h) => h.score)).toEqual([12, 1]);
    expect(s.highScores[0]!.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const stored = await page.evaluate(() => localStorage.getItem('block-puzzles:save'));
    const save = JSON.parse(stored!) as { version: number; endless: { highScores: unknown[] } };
    expect(save.version).toBe(1);
    expect(save.endless.highScores).toHaveLength(2);
  });
});
