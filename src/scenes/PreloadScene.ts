import Phaser from 'phaser';
import { PAL, SCENES, TXT } from '../config';
import { ctx } from '../services/AppContext';
import { t } from '../services/I18n';
import { logo, starfield, text } from '../ui/draw';
import { BaseScene } from './BaseScene';

/** S-01 · Loading: logo, progress bar, «Торкніться, щоб почати», version. */
export class PreloadScene extends BaseScene {
  ready = false;
  private loaded = false;
  private filled = false;

  constructor() {
    super(SCENES.preload);
  }

  /** Draws S-01 and loads the sound files; the bar follows the loader. */
  preload(): void {
    this.ready = false;
    this.loaded = false;
    this.filled = false;
    this.resetButtons();
    starfield(this);
    logo(this, 128, 400, 44, 48, 9);
    text(this, 360, 620, t('game.title'), { size: 60, weight: 800, color: TXT.white });

    const bar = { x: 140, y: 760, w: 440, h: 20 };
    const bg = this.add.graphics();
    bg.fillStyle(PAL.cell, 1);
    bg.fillRoundedRect(bar.x, bar.y, bar.w, bar.h, 10);
    const fill = this.add.graphics();
    const pct = text(this, 360, 830, '0%', { size: 22, color: TXT.muted });
    text(this, 360, 1216, t('boot.version', { version: ctx().version }), {
      size: 20,
      color: TXT.faint,
    });

    // The bar shows the loader progress, but takes at least 450 ms to fill so it stays visible.
    let progress = 0;
    const shown = { v: 0 };
    const draw = () => {
      const v = Math.min(shown.v, progress);
      fill.clear();
      fill.fillStyle(PAL.cyan, 1);
      fill.fillRoundedRect(bar.x, bar.y, Math.max(bar.h, bar.w * v), bar.h, 10);
      pct.setText(`${Math.round(v * 100)}%`);
    };
    this.load.on(Phaser.Loader.Events.PROGRESS, (v: number) => {
      progress = v;
      draw();
    });
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      progress = 1;
      draw();
    });
    this.tweens.add({
      targets: shown,
      v: 1,
      duration: 450,
      onUpdate: draw,
      onComplete: () => {
        this.filled = true;
        this.finish();
      },
    });
    ctx().audio.load(this);
  }

  create(): void {
    this.loaded = true;
    this.finish();
  }

  /** Both the files and the bar animation are done. */
  private finish(): void {
    if (this.loaded && this.filled && !this.ready) this.onLoaded();
  }

  private onLoaded(): void {
    const tap = text(this, 360, 940, t('boot.tapToStart'), {
      size: 30,
      weight: 600,
      color: TXT.magenta,
    });
    this.tweens.add({ targets: tap, alpha: 0.45, duration: 700, yoyo: true, repeat: -1 });
    this.buttons.start = { x: 360, y: 940 };
    this.ready = true;
    // The first gesture unlocks audio; the scene switches on release so that the same
    // tap does not also press a menu button.
    this.input.once('pointerdown', () => ctx().audio.unlock());
    this.input.once('pointerup', () => this.go());
    this.input.keyboard?.once('keydown', () => this.go());
  }

  private go(): void {
    if (!this.scene.isActive()) return;
    ctx().audio.unlock();
    this.scene.start(SCENES.menu);
  }
}
