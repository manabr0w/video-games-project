import Phaser from 'phaser';
import {
  CLEAR_ANIM_MS,
  DRAG_SPEED,
  GAME_OVER_DELAY_MS,
  LAYOUT,
  PAL,
  BLOCK_COLORS,
  SCENES,
  TOUCH_OFFSET_CELLS,
  TRAY_APPEAR_MS,
  TXT,
} from '../config';
import { Board } from '../core/Board';
import { GameSession, type MoveOutcome } from '../core/GameSession';
import { streakMultiplier } from '../core/Scoring';
import { shapeBounds } from '../core/Shapes';
import type { ColorId, Shape } from '../core/types';
import { Effects } from '../fx/Effects';
import { ctx } from '../services/AppContext';
import type { SfxKey } from '../services/AudioService';
import { t } from '../services/I18n';
import { IconButton, pauseGlyph } from '../ui/Button';
import { baked, flatten, panel, starfield, text } from '../ui/draw';
import { BaseScene } from './BaseScene';

const B = LAYOUT.board;
const T = LAYOUT.tray;
const SLOT_W = T.w / 3;
const SLOT_CY = T.y + T.h / 2;

export interface DragState {
  slot: number;
  shape: Shape;
  view: Phaser.GameObjects.Container;
  /** Pointer position when the drag started. */
  startX: number;
  startY: number;
  /** Piece top-left when the drag started (grab point and touch offset applied). */
  originX: number;
  originY: number;
  touch: boolean;
  row: number;
  col: number;
  inBoard: boolean;
  valid: boolean;
}

export const fmt = (n: number): string => n.toLocaleString('uk-UA');
const fmtMult = (m: number): string => String(Math.round(m * 100) / 100);

/** S-12 · Endless mode game screen. Renders GameSession state and forwards player actions. */
export class GameScene extends BaseScene {
  session!: GameSession;
  fx!: Effects;
  busy = false;
  ending = false;
  drag: DragState | null = null;
  private blockImgs: Phaser.GameObjects.Image[][] = [];
  private trayViews: (Phaser.GameObjects.Container | null)[] = [];
  private ghostG!: Phaser.GameObjects.Graphics;
  private highlightG!: Phaser.GameObjects.Graphics;
  private scoreText!: Phaser.GameObjects.Text;
  private bestText!: Phaser.GameObjects.Text;
  private streakText!: Phaser.GameObjects.Text;
  private refilled = false;
  private statics: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super(SCENES.game);
  }

  static slotCenter(i: number): { x: number; y: number } {
    return { x: T.x + SLOT_W * (i + 0.5), y: SLOT_CY };
  }

  create(): void {
    this.resetButtons();
    this.busy = false;
    this.ending = false;
    this.drag = null;
    this.refilled = false;
    this.blockImgs = [];
    this.trayViews = [null, null, null];

    this.session = new GameSession(null, null, ctx().seed ?? undefined);
    this.session.on('trayRefilled', () => {
      this.refilled = true;
    });

    this.statics = [starfield(this)];
    this.buildHud();
    this.buildBoard();
    // Reserved for the power-up panel (later stage): kept empty on purpose (S-12 layout).
    this.statics.push(panel(this, T.x, T.y, T.w, T.h, { stroke: PAL.cyan, strokeAlpha: 0.4 }));
    flatten(this, this.statics);
    this.renderTray(true);
    this.refilled = false;
    this.fx = new Effects(this);

    this.input.on('pointerdown', this.onPointerDown, this);
    this.input.on('pointermove', this.onPointerMove, this);
    this.input.on('pointerup', this.onPointerUp, this);
    this.input.on('pointerupoutside', this.onPointerUp, this);
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.drag) this.cancelDrag();
      else this.openPause();
    });

    const onHidden = () => this.openPause();
    const onMute = () => this.toast(t(ctx().audio.muted ? 'audio.muted' : 'audio.unmuted'));
    this.game.events.on(Phaser.Core.Events.HIDDEN, onHidden);
    this.game.events.on('mute-changed', onMute);
    this.events.once('shutdown', () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden);
      this.game.events.off('mute-changed', onMute);
    });
    this.updateHud();
  }

  // ---------------------------------------------------------------- layout

  private buildHud(): void {
    const H = LAYOUT.hud;
    this.statics.push(panel(this, H.x, H.y, H.w, H.h));
    this.statics.push(
      text(this, 44, 62, t('hud.endless'), {
        size: 22,
        weight: 700,
        color: TXT.lavender,
        align: 0,
      }),
    );
    this.bestText = text(this, 44, 112, '', { size: 24, color: TXT.muted, align: 0 });
    this.scoreText = text(this, 400, 92, '0', { size: 64, weight: 800, color: TXT.cyan });
    this.reg(
      'pause',
      new IconButton(this, LAYOUT.pause.x, LAYOUT.pause.y, PAL.magenta, 'pause', pauseGlyph, () =>
        this.openPause(),
      ),
    );
    // Energy meter row is reserved (later stage); only the streak label is shown on the right.
    this.streakText = text(this, 692, LAYOUT.energyRow.y, '', {
      size: 22,
      weight: 600,
      color: TXT.magenta,
      align: 1,
    });
  }

  private buildBoard(): void {
    const size = B.cell * B.size;
    this.statics.push(
      panel(this, B.x - 12, B.y - 12, size + 24, size + 24, {
        stroke: PAL.cyan,
        strokeAlpha: 0.5,
        lineWidth: 2,
        radius: 24,
      }),
    );
    this.statics.push(
      baked(this, 'board_cells', size, size, (g) => {
        g.fillStyle(PAL.cell, 1);
        for (let r = 0; r < B.size; r++) {
          for (let c = 0; c < B.size; c++) {
            g.fillRoundedRect(c * B.cell + 2, r * B.cell + 2, B.cell - 4, B.cell - 4, 10);
          }
        }
      }).setPosition(B.x, B.y),
    );
    this.highlightG = this.add.graphics().setDepth(25);
    for (let r = 0; r < B.size; r++) {
      const row: Phaser.GameObjects.Image[] = [];
      for (let c = 0; c < B.size; c++) {
        row.push(
          this.add
            .image(B.x + c * B.cell + B.cell / 2, B.y + r * B.cell + B.cell / 2, 'block_cyan')
            .setDepth(20)
            .setVisible(false),
        );
      }
      this.blockImgs.push(row);
    }
    this.ghostG = this.add.graphics().setDepth(26);
  }

  private img(r: number, c: number): Phaser.GameObjects.Image {
    return (this.blockImgs[r] as Phaser.GameObjects.Image[])[c] as Phaser.GameObjects.Image;
  }

  /** Re-renders every board cell from the model. */
  syncBoard(): void {
    for (let r = 0; r < B.size; r++) {
      for (let c = 0; c < B.size; c++) {
        const cell = this.session.board.getCell(r, c);
        const im = this.img(r, c);
        this.tweens.killTweensOf(im);
        im.setScale(1).setAlpha(1);
        if (cell.kind === 'empty') {
          im.setVisible(false);
        } else {
          im.setTexture(`block_${cell.color ?? 'cyan'}`).setVisible(true);
        }
      }
    }
  }

  /** Builds the three tray pieces; new sets pop in (scale 0 → 1, 150 ms, GDD §12). */
  renderTray(animate: boolean): void {
    for (let i = 0; i < 3; i++) {
      this.trayViews[i]?.destroy();
      this.trayViews[i] = null;
      const shape = this.session.tray[i];
      if (!shape) continue;
      const { x, y } = GameScene.slotCenter(i);
      const view = this.pieceView(shape, T.cell, true).setPosition(x, y).setDepth(30);
      if (animate) {
        view.setScale(0);
        this.tweens.add({ targets: view, scale: 1, duration: TRAY_APPEAR_MS, ease: 'Back.Out' });
      }
      this.trayViews[i] = view;
    }
  }

  /** A piece as a container; centred = origin at the bounding-box centre, else top-left. */
  private pieceView(shape: Shape, cell: number, centred: boolean): Phaser.GameObjects.Container {
    const { rows, cols } = shapeBounds(shape);
    const ox = centred ? (-cols * cell) / 2 : 0;
    const oy = centred ? (-rows * cell) / 2 : 0;
    const view = this.add.container(0, 0);
    for (const [r, c] of shape.cells) {
      view.add(
        this.add
          .image(ox + c * cell + cell / 2, oy + r * cell + cell / 2, `block_${shape.color}`)
          .setDisplaySize(cell, cell),
      );
    }
    return view;
  }

  // ---------------------------------------------------------------- input

  private slotAt(x: number, y: number): number {
    if (y < T.y || y > T.y + T.h || x < T.x || x > T.x + T.w) return -1;
    return Math.min(2, Math.floor((x - T.x) / SLOT_W));
  }

  private onPointerDown(p: Phaser.Input.Pointer): void {
    if (p.rightButtonDown()) {
      if (this.drag) this.cancelDrag(); // GDD §4: right click cancels dragging
      return;
    }
    if (this.drag || this.busy || this.ending || this.session.gameOver) return;
    const slot = this.slotAt(p.x, p.y);
    if (slot < 0) return;
    const shape = this.session.tray[slot];
    if (!shape) return;
    this.startDrag(slot, shape, p);
  }

  private startDrag(slot: number, shape: Shape, p: Phaser.Input.Pointer): void {
    const { rows, cols } = shapeBounds(shape);
    const centre = GameScene.slotCenter(slot);
    const left = centre.x - (cols * T.cell) / 2;
    const top = centre.y - (rows * T.cell) / 2;
    // Keep the grab point (GDD §6.3), scaled from tray cells to board cells.
    const k = B.cell / T.cell;
    const grabX = Phaser.Math.Clamp(p.x - left, 0, cols * T.cell) * k;
    const grabY = Phaser.Math.Clamp(p.y - top, 0, rows * T.cell) * k;
    const view = this.pieceView(shape, B.cell, false).setDepth(60).setAlpha(0.8);
    this.trayViews[slot]?.setVisible(false);
    const touch = p.wasTouch;
    this.drag = {
      slot,
      shape,
      view,
      startX: p.x,
      startY: p.y,
      originX: p.x - grabX,
      originY: p.y - grabY - (touch ? TOUCH_OFFSET_CELLS * B.cell : 0),
      touch,
      row: 0,
      col: 0,
      inBoard: false,
      valid: false,
    };
    ctx().audio.play('sfx_pick');
    this.updateDrag(p);
  }

  private onPointerMove(p: Phaser.Input.Pointer): void {
    if (this.drag) this.updateDrag(p);
  }

  private updateDrag(p: Phaser.Input.Pointer): void {
    const d = this.drag;
    if (!d) return;
    // The piece moves DRAG_SPEED times farther than the pointer, counted from the drag start.
    const x = d.originX + (p.x - d.startX) * DRAG_SPEED;
    const y = d.originY + (p.y - d.startY) * DRAG_SPEED;
    d.view.setPosition(x, y);
    // Snap: round the piece's top-left corner to the nearest cell (GDD §6.3).
    d.col = Math.round((x - B.x) / B.cell);
    d.row = Math.round((y - B.y) / B.cell);
    d.inBoard = d.shape.cells.some(([r, c]) => Board.inBounds(d.row + r, d.col + c));
    d.valid = this.session.canPlace(d.slot, d.row, d.col);
    this.drawGhost();
  }

  private drawGhost(): void {
    const g = this.ghostG;
    const h = this.highlightG;
    g.clear();
    h.clear();
    const d = this.drag;
    if (!d || !d.inBoard) return;
    const color = d.valid ? PAL.ghostOk : PAL.ghostBad;
    for (const [r, c] of d.shape.cells) {
      const rr = d.row + r;
      const cc = d.col + c;
      if (!Board.inBounds(rr, cc)) continue;
      const x = B.x + cc * B.cell + 4;
      const y = B.y + rr * B.cell + 4;
      g.fillStyle(color, 0.3);
      g.fillRoundedRect(x, y, B.cell - 8, B.cell - 8, 10);
      g.lineStyle(3, color, 0.95);
      g.strokeRoundedRect(x, y, B.cell - 8, B.cell - 8, 10);
    }
    if (!d.valid) return;
    // Highlight the lines this placement would clear.
    const sim = this.session.board.clone();
    sim.place(d.shape, d.row, d.col);
    const lines = sim.findFullLines();
    const size = B.cell * B.size;
    const pieceColor = BLOCK_COLORS[d.shape.color];
    for (const r of lines.rows) {
      h.fillStyle(0xffffff, 0.16).fillRect(B.x, B.y + r * B.cell, size, B.cell);
      h.lineStyle(3, pieceColor, 0.9).strokeRect(B.x, B.y + r * B.cell, size, B.cell);
    }
    for (const c of lines.cols) {
      h.fillStyle(0xffffff, 0.16).fillRect(B.x + c * B.cell, B.y, B.cell, size);
      h.lineStyle(3, pieceColor, 0.9).strokeRect(B.x + c * B.cell, B.y, B.cell, size);
    }
  }

  private onPointerUp(p: Phaser.Input.Pointer): void {
    const d = this.drag;
    if (!d) return;
    this.updateDrag(p);
    this.drag = null;
    this.ghostG.clear();
    this.highlightG.clear();
    if (d.valid) this.placeDragged(d);
    else this.returnToTray(d, d.inBoard);
  }

  cancelDrag(): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    this.ghostG.clear();
    this.highlightG.clear();
    this.returnToTray(d, false);
  }

  /** Invalid drop: the piece flies back to the tray, no move is spent (GDD §6.3). */
  private returnToTray(d: DragState, invalid: boolean): void {
    if (invalid) ctx().audio.play('sfx_invalid');
    const { rows, cols } = shapeBounds(d.shape);
    const centre = GameScene.slotCenter(d.slot);
    this.busy = true;
    this.tweens.add({
      targets: d.view,
      x: centre.x - (cols * T.cell) / 2,
      y: centre.y - (rows * T.cell) / 2,
      scale: T.cell / B.cell,
      duration: 160,
      ease: 'Cubic.Out',
      onComplete: () => {
        d.view.destroy();
        this.trayViews[d.slot]?.setVisible(true);
        this.busy = false;
      },
    });
  }

  // ---------------------------------------------------------------- moves

  private placeDragged(d: DragState): void {
    const outcome = this.session.place(d.slot, d.row, d.col);
    d.view.destroy();
    /* v8 ignore next 4 */
    if (!outcome.placed) {
      this.trayViews[d.slot]?.setVisible(true);
      return;
    }
    this.trayViews[d.slot]?.destroy();
    this.trayViews[d.slot] = null;
    ctx().audio.play('sfx_place');

    for (const [r, c] of d.shape.cells) {
      const im = this.img(d.row + r, d.col + c);
      im.setTexture(`block_${d.shape.color}`).setVisible(true).setScale(0.8);
      this.tweens.add({ targets: im, scale: 1, duration: 120, ease: 'Back.Out' });
    }
    const { rows, cols } = shapeBounds(d.shape);
    this.fx.floating(
      B.x + (d.col + cols / 2) * B.cell,
      B.y + (d.row + rows / 2) * B.cell,
      `+${outcome.points}`,
      TXT.cyan,
      34,
    );
    this.updateHud();

    const lines = outcome.clearedRows.length + outcome.clearedCols.length;
    if (lines > 0) {
      this.busy = true; // no new actions while the clear animation plays (GDD §6.3)
      this.animateClear(outcome, lines);
      this.time.delayedCall(CLEAR_ANIM_MS, () => {
        this.syncBoard();
        this.busy = false;
        this.afterMove();
      });
    } else {
      this.afterMove();
    }
  }

  private animateClear(o: MoveOutcome, lines: number): void {
    for (const r of o.clearedRows) this.fx.flashLine('row', r);
    for (const c of o.clearedCols) this.fx.flashLine('col', c);
    for (const cell of o.clearedCells) {
      const im = this.img(cell.row, cell.col);
      im.setTexture(`block_${(cell.color ?? 'cyan') as ColorId}`).setVisible(true);
      this.tweens.add({ targets: im, scale: 1.25, alpha: 0, duration: CLEAR_ANIM_MS });
      this.fx.burst(cell.row, cell.col, cell.color, 4);
    }
    const sfx = `sfx_clear_${Math.min(lines, 4)}` as SfxKey;
    ctx().audio.play(sfx);
    const cx = B.x + (B.cell * B.size) / 2;
    const cy = B.y + (B.cell * B.size) / 2;
    if (lines >= 2) {
      this.fx.floating(cx, cy, t('fx.combo', { n: lines }), TXT.magenta, 60, { pop: true });
    }
    if (lines >= 4 && !ctx().save.data.settings.reduceMotion) this.fx.shake();
    if (o.perfectClear) {
      this.fx.wave();
      this.fx.floating(cx, cy - 90, t('fx.perfect'), TXT.yellow, 84, { pop: true });
      ctx().audio.play('sfx_perfect');
    }
  }

  private afterMove(): void {
    if (this.refilled) {
      this.refilled = false;
      this.renderTray(true);
    }
    this.updateHud();
    if (this.session.gameOver && !this.ending) {
      this.ending = true;
      this.time.delayedCall(GAME_OVER_DELAY_MS, () => this.showGameOver());
    }
  }

  private showGameOver(): void {
    const { save, audio } = ctx();
    audio.play('sfx_lose');
    const score = this.session.score;
    const place = save.addHighScore(score);
    ctx().lastPlace = place;
    this.scene.launch(SCENES.gameOver, { score, best: save.bestScore, place, reason: 'noSpace' });
  }

  updateHud(): void {
    const s = this.session;
    const prev = this.scoreText.text;
    this.scoreText.setText(fmt(s.score));
    if (prev !== this.scoreText.text && prev !== '0') {
      this.tweens.add({ targets: this.scoreText, scale: 1.12, duration: 90, yoyo: true });
    }
    this.bestText.setText(t('hud.best', { score: fmt(Math.max(ctx().save.bestScore, s.score)) }));
    this.streakText.setText(
      s.streak >= 2
        ? t('hud.streak', { streak: s.streak, mult: fmtMult(streakMultiplier(s.streak)) })
        : '',
    );
  }

  private toast(msg: string): void {
    const tt = text(this, 360, 1258, msg, { size: 22, weight: 600, color: TXT.main }).setDepth(70);
    this.tweens.add({
      targets: tt,
      alpha: 0,
      delay: 900,
      duration: 300,
      onComplete: () => tt.destroy(),
    });
  }

  openPause(): void {
    if (!this.scene.isActive() || this.session.gameOver || this.ending) return;
    this.cancelDrag();
    this.scene.launch(SCENES.pause);
    this.scene.pause();
  }

  // ---------------------------------------------------------------- test hooks

  setBoardMatrix(m: number[][]): void {
    this.session.setBoard(m);
    this.syncBoard();
  }

  setTrayIds(ids: (string | null)[]): void {
    this.session.setTray(ids);
    this.renderTray(false);
  }
}
