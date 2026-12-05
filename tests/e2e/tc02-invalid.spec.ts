import {
  test,
  expect,
  openGame,
  state,
  layout,
  dragPiece,
  dragPath,
  waitIdle,
  setTray,
  setBoard,
  emptyBoard,
  waitFor,
} from './helpers';

test.describe('TC-02 · Фігура на зайняте місце або за межі поля', () => {
  test('occupied cell: red ghost, piece returns to the tray, no move spent', async ({ page }) => {
    await openGame(page, 202);
    const m = emptyBoard();
    m[3]![3] = 1;
    await setBoard(page, m);
    await setTray(page, ['o2_0', 'dot_0', 'i3_0']);

    await dragPiece(page, 0, 2, 2, async () => {
      const s = await waitFor(page, (st) => st.drag !== null, 'dragging');
      expect(s.drag).toMatchObject({ slot: 0, row: 2, col: 2, inBoard: true, valid: false });
    });
    const after = await waitIdle(page);
    expect(after.moves).toBe(0);
    expect(after.score).toBe(0);
    expect(after.tray.map((p) => p?.id)).toEqual(['o2_0', 'dot_0', 'i3_0']);
    expect(after.board).toEqual(m);
    expect(after.audio.played).toContain('sfx_invalid');
  });

  test('partly outside the board: red ghost, nothing changes', async ({ page }) => {
    await openGame(page, 203);
    await setBoard(page, emptyBoard());
    await setTray(page, ['i4_0', 'dot_0', 'dot_0']);
    await dragPiece(page, 0, 5, 6, async () => {
      const s = await waitFor(page, (st) => st.drag !== null, 'dragging');
      expect(s.drag).toMatchObject({ inBoard: true, valid: false });
    });
    const after = await waitIdle(page);
    expect(after.moves).toBe(0);
    expect(after.tray[0]?.id).toBe('i4_0');
    expect(after.board).toEqual(emptyBoard());
  });

  test('released completely outside the board: piece returns to the tray', async ({ page }) => {
    await openGame(page, 204);
    await setTray(page, ['o2_0', 'dot_0', 'dot_0']);
    const before = await state(page);
    const l = await layout(page);
    // Drop next to the HUD, far above the board.
    await dragPath(page, l.traySlots[0]!, { x: l.board.x + l.board.cell, y: l.canvas.y + 10 });
    const after = await waitIdle(page);
    expect(after.moves).toBe(0);
    expect(after.tray[0]?.id).toBe('o2_0');
    expect(after.board).toEqual(before.board);
  });

  test('a valid position shows a green ghost', async ({ page }) => {
    await openGame(page, 205);
    await setBoard(page, emptyBoard());
    await setTray(page, ['o2_0', 'dot_0', 'dot_0']);
    await dragPiece(page, 0, 4, 4, async () => {
      const s = await waitFor(page, (st) => st.drag !== null, 'dragging');
      expect(s.drag).toMatchObject({ row: 4, col: 4, inBoard: true, valid: true });
    });
    await waitFor(page, (s) => s.moves === 1, 'placed');
  });
});
