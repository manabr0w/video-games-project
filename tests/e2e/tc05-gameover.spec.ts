import {
  test,
  expect,
  openGame,
  dragPiece,
  setTray,
  setBoard,
  waitFor,
  waitScene,
  clickButton,
  waitIdle,
} from './helpers';

const checker = () =>
  Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => ((r + c) % 2 ? 1 : 0)));

test.describe('TC-05 · Жодна фігура не вміщується (без бонусів)', () => {
  test('«Кінець гри» window with the reason «Немає місця»', async ({ page }) => {
    await openGame(page, 505);
    await setBoard(page, checker());
    await setTray(page, ['dot_0', 'o2_0', 'i2_0']);
    await dragPiece(page, 0, 0, 0);
    const over = await waitFor(page, (s) => s.gameOver, 'game over detected');
    expect(over.moves).toBe(1);
    const s = await waitScene(page, 'GameOver');
    expect(s.gameOverResult).toMatchObject({ score: 1, reason: 'noSpace', place: 1 });
    expect(s.audio.played).toContain('sfx_lose');
  });

  test('«Ще раз» starts a new run, «Меню» goes back to the menu', async ({ page }) => {
    // Game Over → new run → Game Over → menu took 28 s of the default 30 s on CI desktop.
    test.setTimeout(60_000);
    await openGame(page, 506);
    await setBoard(page, checker());
    await setTray(page, ['dot_0', 'o2_0', 'i2_0']);
    await dragPiece(page, 0, 0, 0);
    await waitScene(page, 'GameOver');
    await waitFor(page, (s) => s.settled, 'window open');

    await clickButton(page, 'again');
    const fresh = await waitIdle(page);
    expect(fresh.score).toBe(0);
    expect(fresh.moves).toBe(0);
    expect(fresh.gameOver).toBe(false);
    expect(fresh.board!.flat().every((v) => v === 0)).toBe(true);

    await setBoard(page, checker());
    await setTray(page, ['dot_0', 'o2_0', 'i2_0']);
    await dragPiece(page, 0, 0, 0);
    await waitScene(page, 'GameOver');
    await waitFor(page, (s) => s.settled, 'window open');
    await clickButton(page, 'menu');
    await waitScene(page, 'Menu');
  });
});
