import Phaser from 'phaser';
import { audio, TITLE_MUSIC } from '../render/audio';
import { CHARACTER_IDS, getStage } from '@three-lives/engine';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { lookFor } from '../render/characterLook';
import { portraitKey } from '../render/spriteManifest';
import { addScreenOverlays, createBackdrop, type Backdrop } from '../render/stages';
import { addText } from '../render/text';
import { listenForDevCode } from '../dev';

/** "PRESS START" screen: logo + the three lives standing side by side. */
export class TitleScene extends Phaser.Scene {
  private backdrop?: Backdrop;

  constructor() {
    super('Title');
  }

  create(): void {
    const cx = GAME_WIDTH / 2;
    audio.music(this, TITLE_MUSIC);
    audio.ambience(this, null);
    // Menus use the Odyssey without platforms (they'd cut through the portraits).
    this.backdrop = createBackdrop(
      this,
      { ...getStage('odyssey'), platforms: [] },
      { drawn: true },
    );
    addScreenOverlays(this);

    const title = addText(this, cx, 76, 'THREE LIVES', {
      fontSize: '92px',
      fontStyle: 'bold',
      color: '#ffd23f',
      stroke: '#d7263d',
      strokeThickness: 12,
    })
      .setOrigin(0.5)
      .setDepth(50);
    this.tweens.add({
      targets: title,
      y: 82,
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    addText(this, cx, 138, 'THREE POSSIBLE FUTURES.  ONE WINNER.', {
      fontSize: '22px',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    })
      .setOrigin(0.5)
      .setDepth(50);

    // The three lives, facing the camera (portraits if present, boxes otherwise)
    CHARACTER_IDS.forEach((id, i) => {
      const x = cx + (i - 1) * 230;
      const bottom = 420;
      const look = lookFor(id);
      const obj = this.textures.exists(portraitKey(id))
        ? this.add
            .image(x, bottom, portraitKey(id))
            .setOrigin(0.5, 1)
            .setScale(240 / 256)
        : this.add
            .rectangle(x, bottom, 70, 120, look.fill)
            .setOrigin(0.5, 1)
            .setStrokeStyle(3, look.stroke);
      obj.setDepth(50);
      this.tweens.add({
        targets: obj,
        y: bottom - 4,
        duration: 1100 + i * 170,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.add.ellipse(x, bottom + 2, 110, 14, 0x000000, 0.35).setDepth(49);
    });

    // Main menu: PLAY VS CPU (→ character select) and PLAY ONLINE (coming soon).
    const items = [
      { label: 'PLAY VS CPU', go: () => this.scene.start('CharSelect') },
      { label: 'PLAY ONLINE', go: () => this.scene.start('Online') },
    ];
    let selected = 0;
    const texts = items.map((it, i) =>
      addText(this, cx, 448 + i * 36, it.label, {
        fontSize: i === 0 ? '30px' : '24px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#d7263d',
        strokeThickness: 6,
      })
        .setOrigin(0.5)
        .setDepth(50)
        .setInteractive({ useHandCursor: true }),
    );
    const cursor = addText(this, 0, 0, '▶', {
      fontSize: '24px',
      color: '#ffd23f',
      stroke: '#000000',
      strokeThickness: 4,
    })
      .setOrigin(1, 0.5)
      .setDepth(50);
    this.tweens.add({ targets: cursor, alpha: 0.35, duration: 500, yoyo: true, repeat: -1 });
    const highlight = () => {
      texts.forEach((t, i) => {
        t.setColor(i === selected ? '#ffd23f' : '#ffffff').setFontSize(i === selected ? 30 : 24);
      });
      const t = texts[selected];
      cursor.setPosition(t.x - t.width / 2 - 14, t.y);
    };
    highlight();
    let chosen = false;
    const choose = () => {
      if (chosen) return;
      chosen = true;
      items[selected].go();
    };
    const move = (d: number) => {
      selected = (selected + d + items.length) % items.length;
      highlight();
    };
    const kb = this.input.keyboard;
    kb?.on('keydown-UP', () => move(-1));
    kb?.on('keydown-W', () => move(-1));
    kb?.on('keydown-DOWN', () => move(1));
    kb?.on('keydown-S', () => move(1));
    kb?.on('keydown-ENTER', choose);
    kb?.on('keydown-SPACE', choose);
    texts.forEach((t, i) => {
      t.on('pointerover', () => {
        selected = i;
        highlight();
      });
      t.on('pointerdown', () => {
        selected = i;
        choose();
      });
    });

    addText(
      this,
      cx,
      GAME_HEIGHT - 12,
      'DSGN 300 · Designing Your Life · three Odyssey Plans, one fight',
      {
        fontSize: '13px',
        color: '#bbbbcc',
        stroke: '#000000',
        strokeThickness: 3,
      },
    )
      .setOrigin(0.5, 1)
      .setDepth(50);

    listenForDevCode(this, () => this.scene.start('DevMenu'));
  }

  update(time: number, delta: number): void {
    this.backdrop?.update(time, delta);
  }
}
