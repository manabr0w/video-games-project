import {
  test,
  expect,
  openGame,
  dragPiece,
  waitIdle,
  setTray,
  setBoard,
  waitFor,
  type TrayItem,
} from './helpers';

const fits = (board: number[][], item: TrayItem): boolean => {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (item.cells.every(([dr, dc]) => board[r + dr]?.[c + dc] === 0)) return true;
    }
  }
  return false;
};

// Checkerboard: only isolated single cells are free.
const checker = () =>
  Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => ((r + c) % 2 ? 1 : 0)));

test.describe('TC-04 · Використати всі 3 фігури', () => {
  test('3 new pieces appear and at least one of them fits (fairness guarantee)', async ({
    page,
  }) => {
    await openGame(page, 404);
    await setBoard(page, checker());
    await setTray(page, ['dot_0', 'dot_0', 'dot_0']);

    await dragPiece(page, 0, 0, 0);
    await waitFor(page, (s) => s.moves === 1, 'move 1');
    await waitIdle(page);
    await dragPiece(page, 1, 0, 2);
    await waitFor(page, (s) => s.moves === 2, 'move 2');
    const mid = await waitIdle(page);
    expect(mid.tray.map((p) => p?.id ?? null)).toEqual([null, null, 'dot_0']);

    await dragPiece(page, 2, 0, 4);
    await waitFor(page, (s) => s.moves === 3, 'move 3');
    const s = await waitIdle(page);
    expect(s.tray).toHaveLength(3);
    expect(s.tray.every((p) => p !== null)).toBe(true);
    // Only 1x1 fits on this board, so the fairness guarantee must have kicked in.
    expect(s.tray.some((p) => fits(s.board!, p!))).toBe(true);
    expect(s.gameOver).toBe(false);
  });
});
