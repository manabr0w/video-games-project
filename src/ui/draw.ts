import Phaser from 'phaser';
import { Rng } from '../core/Rng';
import { BLOCK_COLORS, FONT, GAME_H, GAME_W, LOGO_CELLS, LOGO_COLORS, PAL, TXT } from '../config';

export function text(
  scene: Phaser.Scene,
  x: number,
  y: number,
  str: string,
  opts: { size?: number; color?: string; weight?: 400 | 600 | 700 | 800; align?: number } = {},
): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, str, {
    fontFamily: FONT,
    fontSize: `${opts.size ?? 28}px`,
    fontStyle: String(opts.weight ?? 400),
    color: opts.color ?? TXT.main,
    align: 'center',
  });
  t.setOrigin(opts.align ?? 0.5, 0.5);
  return t;
}

/**
 * Draws static vector art once into a texture and returns an Image of it.
 * In WebGL, Phaser re-tessellates Graphics every frame; baking keeps static UI cheap
 * (GDD §14.6: 60 FPS on desktop, ≥ 45 on phones).
 */
export function baked(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (g: Phaser.GameObjects.Graphics) => void,
): Phaser.GameObjects.Image {
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    draw(g);
    g.generateTexture(key, Math.ceil(w), Math.ceil(h));
    g.destroy();
  }
  return scene.add.image(0, 0, key).setOrigin(0, 0);
}

/**
 * Merges static objects (background, panels, labels) into one full-screen layer and destroys
 * the originals: one textured quad instead of several overlapping large ones (less overdraw).
 */
export function flatten(
  scene: Phaser.Scene,
  objects: Phaser.GameObjects.GameObject[],
): Phaser.GameObjects.RenderTexture {
  const rt = scene.add.renderTexture(0, 0, GAME_W, GAME_H).setOrigin(0, 0).setDepth(-1);
  rt.draw(objects);
  objects.forEach((o) => o.destroy());
  return rt;
}

export interface PanelOptions {
  stroke?: number;
  strokeAlpha?: number;
  lineWidth?: number;
  radius?: number;
  fill?: number;
}

/** Panel: fill #141A3A, violet stroke 60 %, radius 28 (UI kit). (x, y) = top-left. */
export function panel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: PanelOptions = {},
): Phaser.GameObjects.Image {
  const lw = opts.lineWidth ?? 3;
  const stroke = opts.stroke ?? PAL.violet;
  const alpha = opts.strokeAlpha ?? 0.6;
  const radius = opts.radius ?? 28;
  const fill = opts.fill ?? PAL.panel;
  const pad = Math.ceil(lw);
  const key = `panel_${w}x${h}_${fill}_${stroke}_${alpha}_${lw}_${radius}`;
  return baked(scene, key, w + pad * 2, h + pad * 2, (g) => {
    g.fillStyle(fill, 1);
    g.fillRoundedRect(pad, pad, w, h, radius);
    g.lineStyle(lw, stroke, alpha);
    g.strokeRoundedRect(pad, pad, w, h, radius);
  }).setPosition(x - pad, y - pad);
}

/** Dark background with a deterministic star field. */
export function starfield(scene: Phaser.Scene, count = 90): Phaser.GameObjects.Image {
  return baked(scene, 'bg_stars', GAME_W, GAME_H, (g) => {
    g.fillStyle(PAL.bg, 1);
    g.fillRect(0, 0, GAME_W, GAME_H);
    const rng = new Rng(42);
    for (let i = 0; i < count; i++) {
      g.fillStyle(0xffffff, rng.next() * 0.5 + 0.15);
      g.fillCircle(rng.next() * GAME_W, rng.next() * GAME_H, rng.next() * 2.2 + 0.4);
    }
  });
}

/** Logo made of neon blocks (GDD mockups S-01/S-02). */
export function logo(
  scene: Phaser.Scene,
  x: number,
  y: number,
  size: number,
  rowStep: number,
  cols = 12,
): void {
  for (const [cx, cy, ci] of LOGO_CELLS) {
    if (cx >= cols) continue;
    const color = LOGO_COLORS[ci] ?? 'cyan';
    scene.add
      .image(x + cx * size, y + cy * rowStep, `block_${color}`)
      .setOrigin(0, 0)
      .setDisplaySize(size, size);
  }
}

/** Four-pointed star ✦ drawn as a polygon (no glyph/font dependency). */
export function sparkle(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number): void {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.32;
    pts.push(new Phaser.Math.Vector2(cx + rr * Math.cos(a), cy + rr * Math.sin(a)));
  }
  g.fillPoints(pts, true);
}

/** Pill with ✦ and a value (S-02 balance). */
export function dustPill(scene: Phaser.Scene, x: number, y: number, value: number): void {
  baked(scene, 'dust_pill', 148, 56, (g) => {
    g.fillStyle(PAL.panel, 1);
    g.fillRoundedRect(2, 2, 144, 52, 26);
    g.lineStyle(2, PAL.magenta, 0.8);
    g.strokeRoundedRect(2, 2, 144, 52, 26);
    g.fillStyle(PAL.magenta, 1);
    sparkle(g, 46, 28, 13);
  }).setPosition(x - 2, y - 2);
  text(scene, x + 66, y + 26, String(value), {
    size: 24,
    weight: 700,
    color: TXT.magenta,
    align: 0,
  });
}

/** Five-pointed star ★ drawn as a polygon (no glyph/font dependency). */
export function star(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number): void {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const a = ((-90 + i * 36) * Math.PI) / 180;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(new Phaser.Math.Vector2(cx + rr * Math.cos(a), cy + rr * Math.sin(a)));
  }
  g.fillPoints(pts, true);
}

/** Pill with ★ and a value (S-03/S-13 top bar). */
export function starPill(scene: Phaser.Scene, x: number, y: number, value: number): void {
  baked(scene, 'star_pill', 144, 56, (g) => {
    g.fillStyle(PAL.panel, 1);
    g.fillRoundedRect(2, 2, 140, 52, 26);
    g.lineStyle(2, PAL.yellow, 0.8);
    g.strokeRoundedRect(2, 2, 140, 52, 26);
    g.fillStyle(PAL.yellow, 1);
    star(g, 44, 28, 14);
  }).setPosition(x - 2, y - 2);
  text(scene, x + 64, y + 26, String(value), {
    size: 24,
    weight: 700,
    color: TXT.yellow,
    align: 0,
  });
}

/** Builds the neon block texture for a colour: translucent fill, bright stroke, inner core, glow. */
export function makeBlockTexture(scene: Phaser.Scene, key: string, color: number, s = 76): void {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const r = s * 0.18;
  // soft outer glow
  for (let i = 3; i >= 1; i--) {
    g.lineStyle(2 + i * 2, color, 0.07 * (4 - i));
    g.strokeRoundedRect(3, 3, s - 6, s - 6, r);
  }
  g.fillStyle(color, 0.28);
  g.fillRoundedRect(4, 4, s - 8, s - 8, r);
  g.lineStyle(4, color, 1);
  g.strokeRoundedRect(5, 5, s - 10, s - 10, r);
  g.fillStyle(color, 0.85);
  g.fillRoundedRect(s * 0.28, s * 0.28, s * 0.44, s * 0.44, s * 0.1);
  g.fillStyle(0xffffff, 0.35);
  g.fillRoundedRect(s * 0.33, s * 0.31, s * 0.18, s * 0.08, s * 0.04);
  g.generateTexture(key, s, s);
  g.destroy();
}

export function makeTextures(scene: Phaser.Scene): void {
  for (const [id, color] of Object.entries(BLOCK_COLORS)) {
    makeBlockTexture(scene, `block_${id}`, color);
  }
  const p = scene.make.graphics({ x: 0, y: 0 }, false);
  p.fillStyle(0xffffff, 1);
  p.fillCircle(8, 8, 8);
  p.generateTexture('spark', 16, 16);
  p.destroy();
}
