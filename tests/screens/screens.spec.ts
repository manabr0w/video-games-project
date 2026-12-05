import type { Page } from '@playwright/test';
import {
  test,
  expect,
  layout,
  tap,
  waitScene,
  clickButton,
  waitIdle,
  setBoard,
  setTray,
  dragPiece,
  waitFor,
  openGame,
  emptyBoard,
  type Pt,
} from '../e2e/helpers';

/**
 * Manual-check walkthrough (prompt §6.2): menu → game → moves with a combo and a streak →
 * pause → resume → game over → again → reload (record kept). Captures the screens into
 * docs/testing/screenshots/<project>_<screen>.png for comparison with GDD §13.3.
 */
const DIR = 'docs/testing/screenshots';

async function shot(page: Page, name: string): Promise<void> {
  const project = test.info().project.name.replace('-chromium', '');
  await page.screenshot({ path: `${DIR}/${project}_${name}.png` });
}

/** Waits until the top scene finished its opening animation, then for two rendered frames. */
async function settled(page: Page): Promise<void> {
  await waitFor(page, (s) => s.settled, 'scene settled');
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null)))),
  );
}

const checker = () =>
  Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => ((r + c) % 2 ? 1 : 0)));

test('walkthrough with screenshots S-01, S-02, S-12, S-09, S-16, Game Over', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?test=1&seed=2026');
  await page.waitForFunction(() => window.__BP__?.getState().ready === true);
  await settled(page);
  await shot(page, 'S-01_loading');

  await tap(page, (await layout(page)).buttons.start as Pt);
  await waitScene(page, 'Menu');
  await settled(page);
  await shot(page, 'S-02_menu');

  await clickButton(page, 'records');
  await waitScene(page, 'Records');
  await settled(page);
  await shot(page, 'S-13_records_empty');
  await clickButton(page, 'back');
  await waitScene(page, 'Menu');

  await clickButton(page, 'endless');
  await waitScene(page, 'Game');
  await waitIdle(page);
  await settled(page);
  await shot(page, 'S-12_endless_start');

  // Combo: the I4 piece completes row 4 and column 0 at once; ghost + line highlight first.
  const m = emptyBoard();
  for (let c = 4; c < 8; c++) m[4]![c] = 1;
  for (let r = 0; r < 8; r++) if (r !== 4) m[r]![0] = 1;
  m[1]![5] = 1;
  m[1]![6] = 1;
  m[6]![3] = 1;
  await setBoard(page, m);
  await setTray(page, ['i4_0', 'dot_0', 'o2_0']);
  await settled(page);
  await shot(page, 'S-12_endless');
  await dragPiece(page, 0, 4, 0, async () => {
    await waitFor(page, (s) => s.drag?.valid === true, 'green ghost');
    await settled(page);
    await shot(page, 'S-12_ghost_line_highlight');
  });
  await waitFor(page, (s) => s.fx.includes('Комбо ×2'), 'combo text');
  await shot(page, 'S-12_combo');
  await waitIdle(page);

  // Second clearing move → streak ×2 label in the HUD (setBoard does not touch the streak).
  const m2 = emptyBoard();
  for (let c = 0; c < 7; c++) m2[2]![c] = 1; // row 2 waits for (2,7)
  m2[5]![2] = 1;
  m2[6]![2] = 1;
  m2[6]![3] = 1;
  await setBoard(page, m2);
  await dragPiece(page, 1, 2, 7);
  const st = await waitFor(page, (s) => s.streak === 2 && !s.busy, 'streak 2');
  expect(st.multiplier).toBe(1.25);
  await settled(page);
  await shot(page, 'S-12_streak');

  // Invalid position → red ghost
  await dragPiece(page, 2, 5, 2, async () => {
    await waitFor(page, (s) => s.drag !== null && !s.drag.valid, 'red ghost');
    await settled(page);
    await shot(page, 'S-12_ghost_invalid');
  });
  await waitIdle(page);

  await clickButton(page, 'pause');
  await waitScene(page, 'Pause');
  await settled(page);
  await shot(page, 'S-09_pause');
  await clickButton(page, 'exit');
  await settled(page);
  await shot(page, 'S-16_confirm_exit');
  await clickButton(page, 'confirmCancel');
  await clickButton(page, 'resume');
  await waitScene(page, 'Game');
  await waitIdle(page);

  // Lose: checkerboard, only 1x1 fits.
  await setBoard(page, checker());
  await setTray(page, ['dot_0', 'o2_0', 'i2_0']);
  await dragPiece(page, 0, 0, 0);
  await waitScene(page, 'GameOver');
  await settled(page);
  const over = await waitFor(page, (s) => s.gameOverResult !== null, 'result');
  expect(over.gameOverResult?.place).toBe(1);
  await shot(page, 'S-12_game_over');

  await clickButton(page, 'again');
  await waitIdle(page);

  // Reload: the record must still be there.
  await page.reload();
  await openGame(page, 2026);
  const after = await waitIdle(page);
  expect(after.record).toBe(over.gameOverResult?.score);
  await settled(page);
  await shot(page, 'S-12_after_reload_record');

  // S-13 with the finished run in the top-10 (reload → menu → «Рекорди»).
  await page.goto('/?test=1&seed=2026');
  await page.waitForFunction(() => window.__BP__?.getState().ready === true);
  await tap(page, (await layout(page)).buttons.start as Pt);
  await waitScene(page, 'Menu');
  await clickButton(page, 'records');
  const rec = await waitScene(page, 'Records');
  expect(rec.records?.[0]?.score).toBe(over.gameOverResult?.score);
  await settled(page);
  await shot(page, 'S-13_records');
});
