import type { Page } from '@playwright/test';
import {
  test,
  expect,
  openGame,
  state,
  layout,
  tap,
  dragPiece,
  waitFor,
  waitScene,
  waitIdle,
  clickButton,
  setBoard,
  setTray,
  emptyBoard,
} from './helpers';

const openPause = async (page: Page) => {
  await clickButton(page, 'pause');
  await waitScene(page, 'Pause');
  await waitFor(page, (s) => s.settled, 'pause open');
};

async function setVisibility(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (h ? 'hidden' : 'visible'),
    });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

test.describe('S-09 · Пауза', () => {
  test('pause button opens the pause, «Продовжити» resumes the same run', async ({ page }) => {
    await openGame(page, 901);
    await setBoard(page, emptyBoard());
    await setTray(page, ['o2_0', 'dot_0', 'dot_0']);
    await dragPiece(page, 0, 0, 0);
    await waitFor(page, (s) => s.moves === 1, 'move');
    await waitIdle(page);
    await openPause(page);
    await clickButton(page, 'resume');
    const s = await waitIdle(page);
    expect(s.moves).toBe(1);
    expect(s.score).toBe(4);
  });

  test('Esc opens the pause and Esc closes it', async ({ page }) => {
    await openGame(page, 902);
    await page.keyboard.press('Escape');
    await waitScene(page, 'Pause');
    await waitFor(page, (s) => s.settled, 'pause open');
    await page.keyboard.press('Escape');
    await waitScene(page, 'Game');
  });

  test('a tap outside the window closes the pause', async ({ page }) => {
    await openGame(page, 903);
    await openPause(page);
    const l = await layout(page);
    await tap(page, { x: l.canvas.x + l.canvas.width / 2, y: l.canvas.y + l.canvas.height * 0.03 });
    await waitScene(page, 'Game');
  });

  test('losing tab focus pauses the game automatically (visibilitychange)', async ({ page }) => {
    await openGame(page, 904);
    await setVisibility(page, true);
    await setVisibility(page, false);
    await waitScene(page, 'Pause');
    await waitFor(page, (s) => s.settled, 'pause open');
    await clickButton(page, 'resume');
    await waitScene(page, 'Game');
  });

  test('«Почати заново» starts a fresh run', async ({ page }) => {
    await openGame(page, 905);
    await setTray(page, ['dot_0', 'dot_0', 'dot_0']);
    await dragPiece(page, 0, 3, 3);
    await waitFor(page, (s) => s.moves === 1, 'move');
    await waitIdle(page);
    await openPause(page);
    await clickButton(page, 'restart');
    const s = await waitIdle(page);
    expect(s.moves).toBe(0);
    expect(s.score).toBe(0);
    expect(s.board!.flat().every((v) => v === 0)).toBe(true);
  });

  test('«Вийти в меню» asks for confirmation; «Скасувати» keeps the pause', async ({ page }) => {
    await openGame(page, 906);
    await openPause(page);
    await clickButton(page, 'exit');
    await waitFor(page, (s) => s.scene === 'Pause', 'still paused');
    await clickButton(page, 'confirmCancel');
    expect((await state(page)).scene).toBe('Pause');
    await clickButton(page, 'exit');
    await clickButton(page, 'confirmExit');
    await waitScene(page, 'Menu');
  });

  test('Esc during a drag cancels the drag first, the next Esc pauses @desktop', async ({
    page,
  }) => {
    await openGame(page, 907);
    await setTray(page, ['o2_0', 'dot_0', 'dot_0']);
    const l = await layout(page);
    await page.mouse.move(l.traySlots[0]!.x, l.traySlots[0]!.y);
    await page.mouse.down();
    await page.mouse.move(l.board.x + l.board.cell * 2, l.board.y + l.board.cell * 2, { steps: 5 });
    await waitFor(page, (s) => s.drag !== null, 'dragging');
    await page.keyboard.press('Escape');
    const s = await waitIdle(page);
    expect(s.tray[0]?.id).toBe('o2_0');
    expect(s.moves).toBe(0);
    await page.mouse.up();
    await page.keyboard.press('Escape');
    await waitScene(page, 'Pause');
  });

  test('right click during a drag cancels it @desktop', async ({ page }) => {
    await openGame(page, 908);
    await setTray(page, ['o2_0', 'dot_0', 'dot_0']);
    const l = await layout(page);
    await page.mouse.move(l.traySlots[0]!.x, l.traySlots[0]!.y);
    await page.mouse.down();
    await page.mouse.move(l.board.x + l.board.cell * 2, l.board.y + l.board.cell * 2, { steps: 5 });
    await waitFor(page, (s) => s.drag !== null, 'dragging');
    await page.mouse.down({ button: 'right' });
    const s = await waitIdle(page);
    expect(s.tray[0]?.id).toBe('o2_0');
    expect(s.moves).toBe(0);
    await page.mouse.up({ button: 'right' });
    await page.mouse.up();
  });
});
