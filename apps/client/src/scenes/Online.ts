import Phaser from 'phaser';
import { getStage } from '@three-lives/engine';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { addScreenOverlays, createBackdrop, type Backdrop } from '../render/stages';
import { addText } from '../render/text';

/** PLAY ONLINE placeholder: online 1v1 is a stretch goal (see SPEC.md). */
export class OnlineScene extends Phaser.Scene {
  private backdrop?: Backdrop;

  constructor() {
    super('Online');
  }

  create(): void {
    const cx = GAME_WIDTH / 2;
    this.backdrop = createBackdrop(
      this,
      { ...getStage('odyssey'), platforms: [] },
      { drawn: true },
    );
    addScreenOverlays(this);
    this.add.rectangle(cx, GAME_HEIGHT / 2, 620, 250, 0x0a0614, 0.82).setDepth(49);
    addText(this, cx, GAME_HEIGHT / 2 - 60, 'PLAY ONLINE', {
      fontSize: '44px',
      fontStyle: 'bold',
      color: '#ffd23f',
      stroke: '#d7263d',
      strokeThickness: 8,
    })
      .setOrigin(0.5)
      .setDepth(50);
    const soon = addText(this, cx, GAME_HEIGHT / 2 + 4, 'COMING SOON', {
      fontSize: '34px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 6,
    })
      .setOrigin(0.5)
      .setDepth(50);
    this.tweens.add({ targets: soon, alpha: 0.4, duration: 600, yoyo: true, repeat: -1 });
    addText(
      this,
      cx,
      GAME_HEIGHT / 2 + 60,
      'Real-time 1v1 on your own devices. For now, fight the CPU.',
      {
        fontSize: '15px',
        color: '#ccccdd',
        stroke: '#000000',
        strokeThickness: 3,
      },
    )
      .setOrigin(0.5)
      .setDepth(50);
    addText(this, cx, GAME_HEIGHT / 2 + 96, 'ENTER / ESC: BACK', {
      fontSize: '16px',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 3,
    })
      .setOrigin(0.5)
      .setDepth(50);
    const back = () => this.scene.start('Title');
    this.input.keyboard?.once('keydown-ESC', back);
    this.input.keyboard?.once('keydown-ENTER', back);
    this.input.once('pointerdown', back);
  }

  update(time: number, delta: number): void {
    this.backdrop?.update(time, delta);
  }
}
