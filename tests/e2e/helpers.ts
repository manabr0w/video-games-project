import { test as base, expect, type Page, type CDPSession } from '@playwright/test';

export interface Pt {
  x: number;
  y: number;
}

export interface TrayItem {
  id: string;
  cells: [number, number][];
}

export interface BPState {
  scene: string | null;
  ready: boolean;
  board: number[][] | null;
  tray: (TrayItem | null)[];
  score: number;
  moves: number;
  streak: number;
  multiplier: number;
  record: number;
  highScores: { score: number; date: string }[];
  gameOver: boolean;
  busy: boolean;
  drag: { slot: number; row: number; col: number; inBoard: boolean; valid: boolean } | null;
  fx: string[];
  gameOverResult: { score: number; best: number; place: number | null; reason: string } | null;
  settled: boolean;
  records:
    { place: number; score: number; date: string; top3: boolean; highlighted: boolean }[] | null;
  audio: { muted: boolean; unlocked: boolean; played: string[] };
}

export interface BPLayout {
  canvas: { x: number; y: number; width: number; height: number };
  scale: number;
  board: { x: number; y: number; cell: number };
  traySlots: Pt[];
  dragSpeed: number;
  buttons: Record<string, Pt>;
}

/**
 * Test fixture: every console.error / pageerror fails the test (prompt §4).
 */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
      });
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      await use(errors);
      expect(errors, 'browser console must stay clean').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export const state = (page: Page): Promise<BPState> =>
  page.evaluate(() => window.__BP__!.getState() as unknown as BPState);

export const layout = (page: Page): Promise<BPLayout> =>
  page.evaluate(() => window.__BP__!.getLayout() as unknown as BPLayout);

/** Waits for a condition on the game state (no sleeps). */
export async function waitFor(
  page: Page,
  predicate: (s: BPState) => boolean,
  message = 'state condition',
  timeout = 10_000,
): Promise<BPState> {
  let last: BPState | null = null;
  await expect
    .poll(
      async () => {
        last = await state(page);
        return predicate(last);
      },
      { message, timeout, intervals: [50, 100, 100, 200] },
    )
    .toBe(true);
  return last as unknown as BPState;
}

export const waitScene = (page: Page, scene: string) =>
  waitFor(page, (s) => s.scene === scene, `scene ${scene}`);

/** Waits until the game accepts input again (no clear / return animation running). */
export const waitIdle = (page: Page) =>
  waitFor(page, (s) => s.scene === 'Game' && !s.busy && s.drag === null, 'game idle');

const isTouch = (_page: Page): boolean => test.info().project.use.hasTouch === true;

let cdp: CDPSession | null = null;
let cdpPage: Page | null = null;
async function touchSession(page: Page): Promise<CDPSession> {
  if (cdp && cdpPage === page) return cdp;
  cdp = await page.context().newCDPSession(page);
  cdpPage = page;
  return cdp;
}

/** Tap/click at CSS coordinates (touch on the mobile project). */
export async function tap(page: Page, p: Pt): Promise<void> {
  if (isTouch(page)) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

export async function clickButton(page: Page, name: string): Promise<void> {
  const l = await layout(page);
  const b = l.buttons[name];
  if (!b) throw new Error(`Button "${name}" not found; have: ${Object.keys(l.buttons).join(', ')}`);
  await tap(page, b);
}

/**
 * Real drag: mouse down/move/up on desktop, touchStart/touchMove/touchEnd (CDP) on mobile.
 * `beforeRelease` runs while the piece is still held (used to inspect the ghost).
 */
export async function dragPath(
  page: Page,
  from: Pt,
  to: Pt,
  beforeRelease?: () => Promise<void>,
): Promise<void> {
  const steps = 12;
  if (isTouch(page)) {
    const s = await touchSession(page);
    const point = (p: Pt) => [{ x: p.x, y: p.y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
    await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(from) });
    for (let i = 1; i <= steps; i++) {
      const p = {
        x: from.x + ((to.x - from.x) * i) / steps,
        y: from.y + ((to.y - from.y) * i) / steps,
      };
      await s.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(p) });
    }
    if (beforeRelease) await beforeRelease();
    await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps });
    if (beforeRelease) await beforeRelease();
    await page.mouse.up();
  }
}

/**
 * Pointer position that drops the piece grabbed at `from` (its tray centre) with its top-left
 * cell on (row, col). Touch adds the 1.5-cell upward offset of GDD §6.3. The piece moves
 * `dragSpeed` times farther than the pointer, so the pointer travels 1 / dragSpeed of the way.
 */
export function dropPoint(
  l: BPLayout,
  item: TrayItem,
  row: number,
  col: number,
  touch: boolean,
  from: Pt,
): Pt {
  const rows = Math.max(...item.cells.map((c) => c[0])) + 1;
  const cols = Math.max(...item.cells.map((c) => c[1])) + 1;
  const cell = l.board.cell;
  // Where the pointer would end up if the piece followed it 1:1.
  const x = l.board.x + (col + cols / 2) * cell;
  const y = l.board.y + (row + rows / 2) * cell + (touch ? 1.5 * cell : 0);
  return {
    x: from.x + (x - from.x) / l.dragSpeed,
    y: from.y + (y - from.y) / l.dragSpeed,
  };
}

/** Drags tray piece `slot` so its top-left lands on (row, col). */
export async function dragPiece(
  page: Page,
  slot: number,
  row: number,
  col: number,
  beforeRelease?: () => Promise<void>,
): Promise<void> {
  const [s, l] = await Promise.all([state(page), layout(page)]);
  const item = s.tray[slot];
  if (!item) throw new Error(`Tray slot ${slot} is empty`);
  const from = l.traySlots[slot] as Pt;
  await dragPath(page, from, dropPoint(l, item, row, col, isTouch(page), from), beforeRelease);
}

/** Boots the game with the test API and opens the endless mode from the menu. */
export async function openGame(page: Page, seed = 1): Promise<void> {
  await page.goto(`/?test=1&seed=${seed}`);
  await page.waitForFunction(() => window.__BP__?.getState().ready === true);
  const l = await layout(page);
  await tap(page, l.buttons.start as Pt);
  await waitScene(page, 'Menu');
  await clickButton(page, 'endless');
  await waitScene(page, 'Game');
  await waitIdle(page);
}

export const emptyBoard = (): number[][] =>
  Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 0));

export async function setBoard(page: Page, m: number[][]): Promise<void> {
  await page.evaluate((mm) => window.__BP__!.setBoard(mm), m);
}

export async function setTray(page: Page, ids: (string | null)[]): Promise<void> {
  await page.evaluate((x) => window.__BP__!.setTray(x), ids);
}
