import type { PlatformDef, StageDef } from '@three-lives/engine';
import type Phaser from 'phaser';
import { Backdrop, DEPTH, H, W } from './base';

/** Platform colors: top edge highlight, body, underside shadow, and support posts. */
export interface PlatformStyle {
  top: number;
  body: number;
  shadow: number;
  post?: number;
}

/**
 * A stage whose look is a painted PNG (assets/stages/<id>.png). Without the PNG it falls
 * back to a plain two-tone gradient so the stage still works. Platforms are drawn in code
 * from the engine's data, in the stage's own colors.
 */
export class ImageBackdrop extends Backdrop {
  constructor(
    scene: Phaser.Scene,
    stage: StageDef,
    private colors: { sky: number; floor: number },
    private style: PlatformStyle,
  ) {
    super(scene, stage);
  }

  protected drawScenery(): void {
    const g = this.graphics(DEPTH.sky);
    g.fillStyle(this.colors.sky, 1).fillRect(0, 0, W, H);
    g.fillStyle(this.colors.floor, 1).fillRect(0, this.stage.groundY, W, H - this.stage.groundY);
  }

  protected drawPlatform(p: PlatformDef): void {
    const s = this.style;
    const g = this.graphics(DEPTH.platforms);
    if (s.post !== undefined) {
      g.fillStyle(s.post, 1);
      for (const px of [p.x + 10, p.x + p.w - 18])
        g.fillRect(px, p.y + 12, 8, this.stage.groundY - p.y - 12);
    }
    g.fillStyle(0x000000, 0.25).fillRect(p.x - 2, p.y + 12, p.w + 4, 4);
    g.fillStyle(s.body, 1).fillRect(p.x - 4, p.y, p.w + 8, 12);
    g.fillStyle(s.shadow, 1).fillRect(p.x - 4, p.y + 9, p.w + 8, 3);
    g.fillStyle(s.top, 1).fillRect(p.x - 4, p.y, p.w + 8, 3);
  }
}
