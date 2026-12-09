import Phaser from 'phaser';
import type { StageDef } from '@three-lives/engine';

/**
 * Placeholder arena: sky, ground, and the one-way platforms, drawn from the
 * same StageDef the engine uses, so what you see is exactly what you stand on.
 * Step 7 adds per-character arena backdrops behind this.
 */
export function drawStage(scene: Phaser.Scene, stage: StageDef): void {
  const g = scene.add.graphics();

  // Sky
  g.fillGradientStyle(0x1b1340, 0x1b1340, 0x4a2a6a, 0x4a2a6a, 1);
  g.fillRect(0, 0, stage.width, stage.groundY);

  // Ground
  g.fillStyle(0x2b2b38, 1);
  g.fillRect(0, stage.groundY, stage.width, stage.height - stage.groundY);
  g.fillStyle(0x6b6b88, 1);
  g.fillRect(0, stage.groundY, stage.width, 4);

  // One-way platforms: a bright top edge (solid from above) and a faint body.
  for (const p of stage.platforms) {
    g.fillStyle(0x8a6fd1, 0.35);
    g.fillRect(p.x, p.y, p.w, 14);
    g.fillStyle(0xd9c9ff, 1);
    g.fillRect(p.x, p.y, p.w, 4);
  }
}
