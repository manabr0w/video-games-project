import Phaser from 'phaser';
import { BLOCK_COLORS, CLEAR_ANIM_MS, LAYOUT, MAX_PARTICLES } from '../config';
import type { ColorId } from '../core/types';
import { text } from '../ui/draw';

const { board: B } = LAYOUT;

/** Game-feel effects (GDD §7 "Відгук на події", §12 "Ефекти"). */
export class Effects {
  private readonly emitter: Phaser.GameObjects.Particles.ParticleEmitter;
  /** Texts shown recently, newest last (exposed to the test API). */
  readonly log: string[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    this.emitter = scene.add.particles(0, 0, 'spark', {
      emitting: false,
      lifespan: { min: 350, max: 700 },
      speed: { min: 120, max: 380 },
      scale: { start: 0.7, end: 0 },
      alpha: { start: 1, end: 0 },
      blendMode: Phaser.BlendModes.ADD,
      maxAliveParticles: MAX_PARTICLES,
    });
    this.emitter.setDepth(40);
  }

  private remember(s: string): void {
    this.log.push(s);
    if (this.log.length > 20) this.log.shift();
  }

  /** White flash over a cleared row/column. */
  flashLine(kind: 'row' | 'col', index: number): void {
    const size = B.cell * B.size;
    const x = kind === 'row' ? B.x : B.x + index * B.cell;
    const y = kind === 'row' ? B.y + index * B.cell : B.y;
    const w = kind === 'row' ? size : B.cell;
    const h = kind === 'row' ? B.cell : size;
    const r = this.scene.add.rectangle(x + w / 2, y + h / 2, w, h, 0xffffff, 0.75).setDepth(35);
    this.scene.tweens.add({
      targets: r,
      alpha: 0,
      scaleX: kind === 'row' ? 1 : 1.35,
      scaleY: kind === 'col' ? 1 : 1.35,
      duration: CLEAR_ANIM_MS,
      onComplete: () => r.destroy(),
    });
  }

  /** Particles in the colour of the cleared blocks. */
  burst(row: number, col: number, color: ColorId | undefined, count = 4): void {
    this.emitter.setParticleTint(BLOCK_COLORS[color ?? 'cyan']);
    this.emitter.explode(count, B.x + col * B.cell + B.cell / 2, B.y + row * B.cell + B.cell / 2);
  }

  floating(
    x: number,
    y: number,
    str: string,
    color: string,
    size: number,
    opts: { rise?: number; duration?: number; pop?: boolean } = {},
  ): void {
    this.remember(str);
    const t = text(this.scene, x, y, str, { size, weight: 800, color }).setDepth(50);
    t.setStroke('#0b1026', 6);
    if (opts.pop) {
      t.setScale(0.6);
      this.scene.tweens.add({ targets: t, scale: 1.1, duration: 180, ease: 'Back.Out' });
    }
    this.scene.tweens.add({
      targets: t,
      y: y - (opts.rise ?? 70),
      alpha: 0,
      delay: opts.pop ? 500 : 150,
      duration: opts.duration ?? 600,
      onComplete: () => t.destroy(),
    });
  }

  /** A wave of light over the whole board (Perfect Clear). */
  wave(): void {
    const size = B.cell * B.size;
    const r = this.scene.add
      .rectangle(B.x + size / 2, B.y + size / 2, size, size, 0xffffff, 0.5)
      .setDepth(34);
    r.setScale(0.1);
    this.scene.tweens.add({
      targets: r,
      scale: 1,
      alpha: 0,
      duration: 600,
      ease: 'Cubic.Out',
      onComplete: () => r.destroy(),
    });
  }

  shake(): void {
    this.scene.cameras.main.shake(260, 0.01);
  }
}
