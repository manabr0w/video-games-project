import Phaser from 'phaser';
import { PAL, TXT } from '../config';
import { ctx } from '../services/AppContext';
import { baked, text } from './draw';

export type ButtonKind = 'primary' | 'secondary' | 'danger' | 'disabled';

const STYLE: Record<ButtonKind, { fill: number; stroke: number; txt: string }> = {
  primary: { fill: PAL.accent, stroke: PAL.accentLight, txt: TXT.white },
  secondary: { fill: PAL.panel, stroke: PAL.cyan, txt: TXT.main },
  danger: { fill: PAL.panel, stroke: PAL.rose, txt: TXT.rose },
  disabled: { fill: PAL.cell, stroke: PAL.slate, txt: TXT.faint },
};

export interface ButtonOptions {
  fontSize?: number;
  /** Small caption on the right side (e.g. «Скоро» for disabled buttons). */
  badge?: string;
  depth?: number;
}

/** Hit targets are never below 88×88 logical px (GDD §13.1). */
export const MIN_HIT = 88;

/**
 * Button from the UI kit (GDD §13.2): primary (violet fill), secondary (cyan outline),
 * danger (red outline), disabled. (x, y) is the top-left corner.
 */
export class Button {
  readonly zone: Phaser.GameObjects.Zone;
  readonly parts: Phaser.GameObjects.GameObject[] = [];
  readonly cx: number;
  readonly cy: number;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    readonly kind: ButtonKind,
    onClick?: () => void,
    opts: ButtonOptions = {},
  ) {
    const st = STYLE[kind];
    const depth = opts.depth ?? 0;
    const radius = Math.min(h / 2.4, h / 2);
    const texKey = (hover: boolean) => `btn_${kind}_${w}x${h}_${hover ? 'h' : 'n'}`;
    const bake = (hover: boolean) =>
      baked(scene, texKey(hover), w + 6, h + 6, (gr) => {
        gr.fillStyle(st.fill, 1);
        gr.fillRoundedRect(3, 3, w, h, radius);
        gr.lineStyle(hover ? 5 : 3.6, st.stroke, 1);
        gr.strokeRoundedRect(3, 3, w, h, radius);
      });
    bake(true).destroy(); // make sure the hover texture exists
    const g = bake(false)
      .setPosition(x - 3, y - 3)
      .setDepth(depth);
    const draw = (hover: boolean) => g.setTexture(texKey(hover));
    const label_ = text(scene, x + w / 2, y + h / 2, label, {
      size: opts.fontSize ?? 28,
      weight: 600,
      color: st.txt,
    }).setDepth(depth);
    this.parts.push(g, label_);
    if (opts.badge) {
      label_.setX(x + w / 2 - 30);
      const b = text(scene, x + w - 28, y + h / 2, opts.badge, {
        size: 20,
        weight: 600,
        color: TXT.muted,
        align: 1,
      }).setDepth(depth);
      this.parts.push(b);
    }
    this.cx = x + w / 2;
    this.cy = y + h / 2;
    this.zone = scene.add
      .zone(this.cx, this.cy, Math.max(w, MIN_HIT), Math.max(h, MIN_HIT))
      .setDepth(depth);
    this.parts.push(this.zone);
    if (kind !== 'disabled' && onClick) {
      this.zone.setInteractive({ useHandCursor: true });
      this.zone.on('pointerover', () => draw(true));
      this.zone.on('pointerout', () => draw(false));
      this.zone.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (p.getDistance() > 40) return; // ignore drags that end on the button
        ctx().audio.play('sfx_click');
        onClick();
      });
    }
  }

  destroy(): void {
    this.parts.forEach((p) => p.destroy());
  }
}

/** Round icon button (pause, sound) with an 88×88 hit area. */
export class IconButton {
  readonly zone: Phaser.GameObjects.Zone;
  readonly image: Phaser.GameObjects.Image;

  /** `glyphKey` names the glyph so that its texture can be cached. */
  constructor(
    scene: Phaser.Scene,
    readonly cx: number,
    readonly cy: number,
    color: number,
    glyphKey: string,
    glyph: (g: Phaser.GameObjects.Graphics, cx: number, cy: number) => void,
    onClick: () => void,
  ) {
    const S = 76;
    this.image = baked(scene, `icon_${glyphKey}_${color}`, S, S, (g) => {
      g.fillStyle(0x1e1b4b, 1);
      g.fillCircle(S / 2, S / 2, 34);
      g.lineStyle(3.2, color, 1);
      g.strokeCircle(S / 2, S / 2, 34);
      g.fillStyle(color, 1);
      g.lineStyle(4, color, 1);
      glyph(g, S / 2, S / 2);
    }).setPosition(cx - S / 2, cy - S / 2);
    this.zone = scene.add.zone(cx, cy, MIN_HIT, MIN_HIT).setInteractive({ useHandCursor: true });
    this.zone.on('pointerup', () => {
      ctx().audio.play('sfx_click');
      onClick();
    });
  }

  destroy(): void {
    this.image.destroy();
    this.zone.destroy();
  }
}

export function pauseGlyph(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
  g.fillRoundedRect(cx - 12, cy - 14, 8, 28, 2);
  g.fillRoundedRect(cx + 4, cy - 14, 8, 28, 2);
}

export function soundGlyph(muted: boolean) {
  return (g: Phaser.GameObjects.Graphics, cx: number, cy: number): void => {
    // speaker
    g.fillRect(cx - 16, cy - 7, 9, 14);
    g.fillTriangle(cx - 9, cy - 7, cx + 2, cy - 16, cx + 2, cy + 16);
    g.fillTriangle(cx - 9, cy - 7, cx + 2, cy + 16, cx - 9, cy + 7);
    if (muted) {
      g.lineBetween(cx + 7, cy - 8, cx + 19, cy + 8);
      g.lineBetween(cx + 19, cy - 8, cx + 7, cy + 8);
    } else {
      g.beginPath();
      g.arc(cx + 4, cy, 9, -0.9, 0.9);
      g.strokePath();
      g.beginPath();
      g.arc(cx + 4, cy, 16, -0.9, 0.9);
      g.strokePath();
    }
  };
}

export function backGlyph(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
  g.beginPath();
  g.moveTo(cx + 5, cy - 13);
  g.lineTo(cx - 7, cy);
  g.lineTo(cx + 5, cy + 13);
  g.strokePath();
}
