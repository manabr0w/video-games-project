import {
  test,
  expect,
  openGame,
  state,
  dragPiece,
  waitFor,
  waitIdle,
  setTray,
  setBoard,
  emptyBoard,
  clickButton,
  layout,
  tap,
  waitScene,
  type Pt,
} from './helpers';

test.describe('Звук (GDD 13.5)', () => {
  test('first tap unlocks audio; pick/place/click sounds are played', async ({ page }) => {
    await openGame(page, 1001);
    const s0 = await state(page);
    expect(s0.audio.unlocked).toBe(true);
    expect(s0.audio.played).toContain('sfx_click'); // menu button
    await setBoard(page, emptyBoard());
    await setTray(page, ['dot_0', 'dot_0', 'dot_0']);
    await dragPiece(page, 0, 2, 2);
    const s = await waitFor(page, (st) => st.moves === 1, 'move');
    expect(s.audio.played).toEqual(expect.arrayContaining(['sfx_pick', 'sfx_place']));
  });

  test('M mutes and unmutes sound', async ({ page }) => {
    await openGame(page, 1002);
    await page.keyboard.press('m');
    let s = await waitFor(page, (st) => st.audio.muted, 'muted');
    const playedBefore = s.audio.played.length;
    await setBoard(page, emptyBoard());
    await setTray(page, ['dot_0', 'dot_0', 'dot_0']);
    await dragPiece(page, 0, 1, 1);
    s = await waitFor(page, (st) => st.moves === 1, 'move');
    expect(s.audio.played.length).toBe(playedBefore); // nothing played while muted
    await waitIdle(page);
    await page.keyboard.press('m');
    await waitFor(page, (st) => !st.audio.muted, 'unmuted');
    await dragPiece(page, 1, 5, 5);
    s = await waitFor(page, (st) => st.moves === 2, 'move 2');
    expect(s.audio.played.slice(playedBefore)).toContain('sfx_place');
  });

  test('the sound button in the menu toggles mute', async ({ page }) => {
    await page.goto('/?test=1&seed=1');
    await page.waitForFunction(() => window.__BP__?.getState().ready === true);
    await tap(page, (await layout(page)).buttons.start as Pt);
    await waitScene(page, 'Menu');
    await clickButton(page, 'sound');
    await waitFor(page, (s) => s.audio.muted, 'muted');
    await clickButton(page, 'sound');
    await waitFor(page, (s) => !s.audio.muted, 'unmuted');
  });

  test('clearing lines plays sfx_clear_N', async ({ page }) => {
    await openGame(page, 1003);
    const m = emptyBoard();
    for (let c = 0; c < 7; c++) m[2]![c] = 1;
    m[6]![6] = 1;
    await setBoard(page, m);
    await setTray(page, ['dot_0', 'dot_0', 'dot_0']);
    await dragPiece(page, 0, 2, 7);
    await waitFor(page, (st) => st.moves === 1, 'move');
    const s = await waitIdle(page);
    expect(s.audio.played).toContain('sfx_clear_1');
  });
});
