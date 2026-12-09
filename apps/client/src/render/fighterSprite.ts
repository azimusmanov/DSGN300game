import Phaser from 'phaser';
import type { FighterState } from '@three-lives/engine';
import { bodyRect } from '@three-lives/engine';
import { FONT } from '../config';
import { lookFor } from './characterLook';

const SLOT_COLORS = ['#ffd23f', '#5fa8ff'];

/**
 * Draws one fighter by READING engine state; it never changes it.
 * Placeholder: a colored rectangle sized to the engine's body box, with an
 * "eye" on the facing side so you can see which way the fighter faces.
 * Step 8 swaps this for sprite-sheet animation driven by state + stateFrame.
 */
export class FighterSprite {
  private body: Phaser.GameObjects.Rectangle;
  private eye: Phaser.GameObjects.Rectangle;
  private label: Phaser.GameObjects.Text;
  private tag: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, fighter: FighterState) {
    const look = lookFor(fighter.characterId);
    this.body = scene.add.rectangle(0, 0, 10, 10, look.fill).setOrigin(0, 0);
    this.body.setStrokeStyle(3, look.stroke);
    this.eye = scene.add.rectangle(0, 0, 10, 6, look.stroke).setOrigin(0.5);
    this.label = scene.add
      .text(0, 0, look.short, {
        fontFamily: FONT,
        fontSize: '11px',
        fontStyle: 'bold',
        color: look.text,
      })
      .setOrigin(0.5);
    this.tag = scene.add
      .text(0, 0, `P${fighter.slot + 1}`, {
        fontFamily: FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: SLOT_COLORS[fighter.slot],
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1);
  }

  update(f: FighterState): void {
    const r = bodyRect(f);
    this.body.setPosition(r.x, r.y).setSize(r.w, r.h);
    this.eye.setPosition(f.x + f.facing * (r.w / 2 - 9), r.y + 14);
    this.label.setPosition(f.x, r.y + r.h / 2).setAngle(r.h < r.w * 1.6 ? 0 : -90);
    this.tag.setPosition(f.x, r.y - 6);
  }

  destroy(): void {
    this.body.destroy();
    this.eye.destroy();
    this.label.destroy();
    this.tag.destroy();
  }
}
