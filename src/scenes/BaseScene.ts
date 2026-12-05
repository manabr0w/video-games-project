import Phaser from 'phaser';

/** Scene that records the centres of its buttons (used by the `?test=1` API). */
export abstract class BaseScene extends Phaser.Scene {
  buttons: Record<string, { x: number; y: number }> = {};
  /** False while an opening animation is still running (modals). */
  settled = true;

  protected resetButtons(): void {
    this.buttons = {};
  }

  protected reg<T extends { cx: number; cy: number }>(name: string, b: T): T {
    this.buttons[name] = { x: b.cx, y: b.cy };
    return b;
  }
}
