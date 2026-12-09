import Phaser from 'phaser';
import { FONT, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { CHARACTER_LOOKS } from '../render/characterLook';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    const cx = GAME_WIDTH / 2;

    this.add
      .text(cx, 120, 'THREE LIVES', {
        fontFamily: FONT,
        fontSize: '88px',
        fontStyle: 'bold',
        color: '#ffd23f',
        stroke: '#d7263d',
        strokeThickness: 10,
      })
      .setOrigin(0.5);

    this.add
      .text(cx, 195, 'THREE POSSIBLE FUTURES.  ONE WINNER.', {
        fontFamily: FONT,
        fontSize: '22px',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    // The three lives, as placeholder rectangles until real sprites land.
    const looks = Object.values(CHARACTER_LOOKS);
    looks.forEach((look, i) => {
      const x = cx + (i - 1) * 200;
      this.add
        .rectangle(x, 360, 56, 96, look.fill)
        .setOrigin(0.5, 1)
        .setStrokeStyle(3, look.stroke);
      this.add
        .text(x, 380, look.name, { fontFamily: FONT, fontSize: '16px', color: '#cccccc' })
        .setOrigin(0.5, 0);
    });

    const prompt = this.add
      .text(cx, 465, 'PRESS ENTER', {
        fontFamily: FONT,
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.15, duration: 500, yoyo: true, repeat: -1 });

    this.add
      .text(
        cx,
        GAME_HEIGHT - 18,
        'DSGN 300 · Designing Your Life · Odyssey Plans, but make it a fighting game',
        {
          fontFamily: FONT,
          fontSize: '13px',
          color: '#777777',
        },
      )
      .setOrigin(0.5);

    const start = () => this.scene.start('Fight');
    this.input.keyboard?.once('keydown-ENTER', start);
    this.input.keyboard?.once('keydown-SPACE', start);
    this.input.once('pointerdown', start);
  }
}
