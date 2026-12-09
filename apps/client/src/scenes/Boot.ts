import Phaser from 'phaser';
import { START_SCENE } from '../config';

/**
 * Loads assets. Nothing to load yet: fighters are colored rectangles until step 8
 * adds the asset manifest. Missing files must never block the game, so load errors
 * are logged and the renderer falls back to rectangles.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      console.warn(`[boot] missing asset, using fallback: ${file.key} (${file.src})`);
    });
  }

  create(): void {
    const known = this.scene.manager.keys as Record<string, unknown>;
    const target =
      START_SCENE && START_SCENE !== 'Boot' && known[START_SCENE] ? START_SCENE : 'Title';
    this.scene.start(target);
  }
}
