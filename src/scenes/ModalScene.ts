import Phaser from 'phaser';
import { GAME_H, GAME_W, PAL, TXT } from '../config';
import { panel, text } from '../ui/draw';
import { BaseScene } from './BaseScene';

/** Overlay scene: dimmed backdrop (60–66 %) and a modal that opens with scale 0.9 → 1 in 150 ms. */
export abstract class ModalScene extends BaseScene {
  protected backdrop!: Phaser.GameObjects.Rectangle;

  protected openModal(
    y: number,
    h: number,
    title: string,
    stroke: number = PAL.violet,
  ): Phaser.GameObjects.Zone {
    // Oversized so the zoom-in animation never reveals the edges.
    this.backdrop = this.add
      .rectangle(GAME_W / 2, GAME_H / 2, GAME_W * 1.4, GAME_H * 1.4, PAL.dim, 0.66)
      .setInteractive();
    panel(this, 52, y, 616, h, { stroke, strokeAlpha: 0.9, lineWidth: 4, radius: 40 });
    // Swallows taps on the modal itself so that they do not count as "outside".
    const body = this.add.zone(360, y + h / 2, 616, h).setInteractive();
    text(this, 360, y + 76, title, { size: 40, weight: 800, color: TXT.white });
    const cam = this.cameras.main;
    cam.setZoom(0.9);
    this.settled = false;
    this.tweens.add({
      targets: cam,
      zoom: 1,
      duration: 150,
      ease: 'Cubic.Out',
      onComplete: () => {
        this.settled = true;
      },
    });
    return body;
  }
}
