import { PAL, SCENES, TXT } from '../config';
import { ctx } from '../services/AppContext';
import { t } from '../services/I18n';
import { logo, starfield, text } from '../ui/draw';
import { BaseScene } from './BaseScene';

/** S-01 · Loading: logo, progress bar, «Торкніться, щоб почати», version. */
export class PreloadScene extends BaseScene {
  ready = false;

  constructor() {
    super(SCENES.preload);
  }

  create(): void {
    this.ready = false;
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

    // All assets are generated or bundled, so loading is quick; the bar still reports it.
    const progress = { v: 0 };
    this.tweens.add({
      targets: progress,
      v: 1,
      duration: 450,
      onUpdate: () => {
        fill.clear();
        fill.fillStyle(PAL.cyan, 1);
        fill.fillRoundedRect(bar.x, bar.y, Math.max(bar.h, bar.w * progress.v), bar.h, 10);
        pct.setText(`${Math.round(progress.v * 100)}%`);
      },
      onComplete: () => this.onLoaded(),
    });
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
