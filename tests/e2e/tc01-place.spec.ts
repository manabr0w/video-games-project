import {
  test,
  expect,
  openGame,
  state,
  dragPiece,
  waitIdle,
  setTray,
  setBoard,
  emptyBoard,
  waitFor,
} from './helpers';

test.describe('TC-01 · Перетягнути фігуру на вільне місце', () => {
  test('piece is placed, score +N, piece leaves the tray, move +1', async ({ page }) => {
    await openGame(page, 101);
    await setBoard(page, emptyBoard());
    await setTray(page, ['t_0', 'o2_0', 'i3_0']);
    const before = await state(page);
    expect(before.score).toBe(0);
    expect(before.moves).toBe(0);

    await dragPiece(page, 0, 2, 3); // T: cells (2,3)(2,4)(2,5)(3,4)
    const after = await waitFor(page, (s) => s.moves === 1 && !s.busy, 'move registered');

    expect(after.score).toBe(4); // +1 per cell
    expect(after.tray[0]).toBeNull();
    expect(after.tray[1]?.id).toBe('o2_0');
    const b = after.board!;
    expect([b[2]![3], b[2]![4], b[2]![5], b[3]![4]]).toEqual([1, 1, 1, 1]);
    expect(b.flat().reduce((a, v) => a + v, 0)).toBe(4);
    expect(after.audio.played).toContain('sfx_place');
  });

  test('the generated tray can be played with a real drag', async ({ page }) => {
    await openGame(page, 7);
    const s = await state(page);
    const slot = s.tray.findIndex((p) => p !== null);
    await dragPiece(page, slot, 0, 0);
    const after = await waitFor(page, (st) => st.moves === 1, 'move registered');
    await waitIdle(page);
    const cells = s.tray[slot]!.cells.length;
    expect(after.score).toBe(cells);
    expect(after.tray[slot]).toBeNull();
  });
});
