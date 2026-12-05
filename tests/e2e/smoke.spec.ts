import {
  test,
  expect,
  openGame,
  state,
  dragPiece,
  waitFor,
  waitScene,
  waitIdle,
  clickButton,
  type TrayItem,
} from './helpers';

interface Move {
  slot: number;
  row: number;
  col: number;
  lines: number;
}

function linesAfter(board: number[][], item: TrayItem, row: number, col: number): number {
  const b = board.map((r) => [...r]);
  for (const [dr, dc] of item.cells) b[row + dr]![col + dc] = 1;
  let n = 0;
  for (let i = 0; i < 8; i++) {
    if (b[i]!.every((v) => v === 1)) n++;
    if (b.every((r) => r[i] === 1)) n++;
  }
  return n;
}

/** A deliberately poor player: scattered placements that avoid clearing lines → short games. */
function chooseMove(board: number[][], tray: (TrayItem | null)[], turn: number): Move | null {
  let best: Move | null = null;
  tray.forEach((item, slot) => {
    if (!item) return;
    for (let k = 0; k < 64; k++) {
      const idx = (k * 23 + turn * 11) % 64;
      const row = Math.floor(idx / 8);
      const col = idx % 8;
      if (!item.cells.every(([dr, dc]) => board[row + dr]?.[col + dc] === 0)) continue;
      const lines = linesAfter(board, item, row, col);
      if (!best || lines < best.lines) best = { slot, row, col, lines };
    }
  });
  return best;
}

test.describe('Smoke · повна гра від меню до Game Over', () => {
  test('menu → endless → real moves until Game Over → again → pause → exit, no console errors', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await openGame(page, 9001);
    let s = await state(page);
    let turn = 0;
    while (!s.gameOver) {
      const mv = chooseMove(s.board!, s.tray, turn);
      expect(mv, 'game must be over when nothing fits').not.toBeNull();
      const before = s.moves;
      await dragPiece(page, mv!.slot, mv!.row, mv!.col);
      s = await waitFor(page, (st) => st.moves === before + 1, `move ${before + 1}`);
      if (!s.gameOver) s = await waitIdle(page);
      turn++;
      expect(turn, 'the run should end within 150 moves').toBeLessThan(150);
    }
    const over = await waitScene(page, 'GameOver');
    expect(over.gameOverResult?.score).toBe(over.score);
    expect(over.gameOverResult?.place).toBe(1);
    expect(over.record).toBe(over.score);

    await waitFor(page, (st) => st.settled, 'game over window');
    await clickButton(page, 'again');
    await waitIdle(page);
    await clickButton(page, 'pause');
    await waitScene(page, 'Pause');
    await waitFor(page, (st) => st.settled, 'pause open');
    await clickButton(page, 'exit');
    await clickButton(page, 'confirmExit');
    await waitScene(page, 'Menu');
  });
});
