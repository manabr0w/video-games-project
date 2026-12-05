import {
  test,
  expect,
  openGame,
  dragPiece,
  waitIdle,
  setTray,
  setBoard,
  emptyBoard,
  waitFor,
} from './helpers';

test.describe('TC-03 · Заповнити рядок і стовпець одним ходом', () => {
  test('row + column cleared together, +30·m points, «Комбо ×2»', async ({ page }) => {
    await openGame(page, 303);
    const m = emptyBoard();
    for (let c = 0; c < 7; c++) m[7]![c] = 1; // row 7 without (7,7)
    for (let r = 0; r < 7; r++) m[r]![7] = 1; // col 7 without (7,7)
    m[3]![2] = 1; // keeps the board from becoming a Perfect Clear
    await setBoard(page, m);
    await setTray(page, ['dot_0', 'o3_0', 'o3_0']);

    await dragPiece(page, 0, 7, 7);
    const s = await waitFor(page, (st) => st.moves === 1, 'move registered');
    // multiplier of the first clearing move of a streak is 1
    expect(s.streak).toBe(1);
    expect(s.score).toBe(1 + 30 * s.multiplier);
    const idle = await waitIdle(page);
    const b = idle.board!;
    expect(b[7]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(b.map((row) => row[7])).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(b.flat().reduce((a, v) => a + v, 0)).toBe(1);
    expect(idle.fx).toContain('Комбо ×2');
    expect(idle.audio.played).toContain('sfx_clear_2');
  });

  test('second clearing move in a row uses m = 1.25: 2 cells + ⌊30·1.25⌋ = 39', async ({
    page,
  }) => {
    await openGame(page, 304);
    const m = emptyBoard();
    for (let c = 0; c < 7; c++) {
      m[0]![c] = 1; // row 0 without (0,7) — cleared by move 1
      m[1]![c] = 1; // row 1 without (1,7)
    }
    for (let r = 2; r < 8; r++) m[r]![7] = 1; // col 7 without (0,7),(1,7)
    m[5]![3] = 1; // no Perfect Clear
    await setBoard(page, m);
    await setTray(page, ['dot_0', 'i2_1', 'o3_0']); // i2_1 = vertical 1x2

    await dragPiece(page, 0, 0, 7); // clears row 0
    await waitFor(page, (st) => st.moves === 1, 'move 1');
    const s1 = await waitIdle(page);
    expect(s1.score).toBe(11);
    expect(s1.streak).toBe(1);

    await dragPiece(page, 1, 0, 7); // fills (0,7),(1,7): row 1 + col 7
    await waitFor(page, (st) => st.moves === 2, 'move 2');
    const s2 = await waitIdle(page);
    expect(s2.streak).toBe(2);
    expect(s2.multiplier).toBe(1.25);
    expect(s2.score).toBe(11 + 2 + Math.floor(30 * 1.25));
    expect(s2.fx).toContain('Комбо ×2');
    expect(s2.board!.flat().reduce((a, v) => a + v, 0)).toBe(1);
  });

  test('Perfect Clear gives +300 and shows PERFECT', async ({ page }) => {
    await openGame(page, 305);
    const m = emptyBoard();
    for (let c = 0; c < 7; c++) m[4]![c] = 1;
    await setBoard(page, m);
    await setTray(page, ['dot_0', 'o3_0', 'o3_0']);
    await dragPiece(page, 0, 4, 7);
    await waitFor(page, (st) => st.moves === 1, 'move');
    const s = await waitIdle(page);
    expect(s.score).toBe(1 + 10 + 300);
    expect(s.fx).toContain('PERFECT');
    expect(s.board!.flat().every((v) => v === 0)).toBe(true);
  });
});
