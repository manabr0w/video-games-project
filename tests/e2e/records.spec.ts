import type { Page } from '@playwright/test';
import {
  test,
  expect,
  layout,
  tap,
  clickButton,
  waitScene,
  waitFor,
  waitIdle,
  dragPiece,
  setBoard,
  setTray,
  type Pt,
} from './helpers';

const SAVE_KEY = 'block-puzzles:save';

const checker = () =>
  Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => ((r + c) % 2 ? 1 : 0)));

/**
 * Seeds a v1 save before the first page load only (a reload keeps what the game wrote).
 * Missing sections are filled with defaults by SaveService.migrate.
 */
async function seedSave(page: Page, partial: object): Promise<void> {
  await page.addInitScript(
    ([key, json]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, json);
    },
    [SAVE_KEY, JSON.stringify({ version: 1, ...partial })] as const,
  );
}

async function toMenu(page: Page): Promise<void> {
  await page.goto('/?test=1&seed=1313');
  await page.waitForFunction(() => window.__BP__?.getState().ready === true);
  await tap(page, (await layout(page)).buttons.start as Pt);
  await waitScene(page, 'Menu');
}

async function openRecords(page: Page) {
  await clickButton(page, 'records');
  return waitScene(page, 'Records');
}

const today = (): string => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
};

test.describe('S-13 · Рекорди', () => {
  test('empty state; «‹» and Esc go back to the menu', async ({ page }) => {
    await toMenu(page);
    expect((await openRecords(page)).records).toEqual([]);
    await clickButton(page, 'back');
    await waitScene(page, 'Menu');
    await openRecords(page);
    await page.keyboard.press('Escape');
    await waitScene(page, 'Menu');
  });

  test('a finished run appears in the table and is highlighted; kept after reload', async ({
    page,
  }) => {
    await seedSave(page, { endless: { highScores: [{ score: 12, date: '2026-11-30' }] } });
    await toMenu(page);

    // One real run that ends after a 1-point move (checkerboard, then a dot).
    await clickButton(page, 'endless');
    await waitIdle(page);
    await setBoard(page, checker());
    await setTray(page, ['dot_0', 'o2_0', 'i2_0']);
    await dragPiece(page, 0, 0, 0);
    await waitScene(page, 'GameOver');
    const over = await waitFor(page, (s) => s.settled && s.gameOverResult !== null, 'result');
    expect(over.gameOverResult).toMatchObject({ score: 1, place: 2 });
    await clickButton(page, 'menu');
    await waitScene(page, 'Menu');

    expect((await openRecords(page)).records).toEqual([
      { place: 1, score: 12, date: '30.11.2026', top3: true, highlighted: false },
      { place: 2, score: 1, date: today(), top3: true, highlighted: true },
    ]);

    await page.reload();
    await toMenu(page);
    const after = await openRecords(page);
    expect(after.records?.map((r) => r.score)).toEqual([12, 1]);
    // The "latest result" mark lives for the session only (DECISIONS D-27).
    expect(after.records?.some((r) => r.highlighted)).toBe(false);
  });

  test('shows at most 10 rows sorted by score, top-3 marked, dates DD.MM.YYYY', async ({
    page,
  }) => {
    const highScores = Array.from({ length: 12 }, (_, i) => ({
      score: 1000 - i * 50,
      date: `2026-12-${String(i + 1).padStart(2, '0')}`,
    }));
    await seedSave(page, { endless: { highScores } });
    await toMenu(page);
    const rows = (await openRecords(page)).records!;
    expect(rows).toHaveLength(10);
    expect(rows.map((r) => r.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(rows.map((r) => r.score)).toEqual(highScores.slice(0, 10).map((h) => h.score));
    expect(rows.filter((r) => r.top3).map((r) => r.place)).toEqual([1, 2, 3]);
    expect(rows[0]!.date).toBe('01.12.2026');
    expect(rows.some((r) => r.highlighted)).toBe(false);
  });
});
