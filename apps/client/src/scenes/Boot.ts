import Phaser from 'phaser';
import { START_SCENE } from '../config';
import { applyPixelFiltering, queueSpriteLoads } from '../render/spriteManifest';
import { audio, queueAudioLoads } from '../render/audio';

/**
 * Loads sprite sheets listed in data/assets.json. Missing files must never
 * block the game: they're counted, reported once, and the renderer draws
 * colored rectangles instead.
 */
export class BootScene extends Phaser.Scene {
  private missing: string[] = [];

  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      this.missing.push(String(file.src));
    });
    queueSpriteLoads(this);
    queueAudioLoads(this);
  }

  create(): void {
    audio.init(this.game);
    const loaded = applyPixelFiltering(this);
    if (this.missing.length) {
      console.info(
        `[boot] ${loaded} sprite sheets loaded, ${this.missing.length} not found (using rectangles for those).`,
      );
    }
    const known = this.scene.manager.keys as Record<string, unknown>;
    const target =
      START_SCENE && START_SCENE !== 'Boot' && known[START_SCENE] ? START_SCENE : 'Title';
    this.scene.start(target);
  }
}
