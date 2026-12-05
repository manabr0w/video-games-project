import Phaser from 'phaser';
import { SCENES } from '../config';
import { makeTextures } from '../ui/draw';

/** Generates the programmatic textures (blocks are drawn in code, GDD §12). */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.boot);
  }

  create(): void {
    makeTextures(this);
    this.scene.start(SCENES.preload);
  }
}
