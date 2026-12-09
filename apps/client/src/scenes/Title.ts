import Phaser from 'phaser';
import { audio } from '../render/audio';
import { CHARACTER_IDS, getStage } from '@three-lives/engine';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { lookFor } from '../render/characterLook';
import { portraitKey } from '../render/spriteManifest';
import { addScreenOverlays, createMenuBackdrop, type Backdrop } from '../render/stages';
import { addText, addTitle, GRADIENTS } from '../render/text';
import { listenForDevCode } from '../dev';
import { fadeIn, fadeTo } from '../render/transition';
import { addControlsOverlay } from '../render/controls';
import { displayName, loadSettings } from '../settings';
import { padHost } from '../net/pad';

/** "PRESS START" screen: logo + the three lives standing side by side. */
export class TitleScene extends Phaser.Scene {
  private backdrop?: Backdrop;

  constructor() {
    super('Title');
  }

  create(): void {
    fadeIn(this);
    addControlsOverlay(this);
    const cx = GAME_WIDTH / 2;
    audio.lobbyMusic(this);
    audio.ambience(this, null);
    // Menus use the Odyssey without platforms (they'd cut through the portraits).
    this.backdrop = createMenuBackdrop(this);
    addScreenOverlays(this);

    const title = addTitle(this, cx, 76, 'THREE LIVES', 82, GRADIENTS.lake, { stroke: '#2a1550' })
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
      color: '#fff6dc',
      stroke: '#4e2a84',
      strokeThickness: 5,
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
      // A saved name skips the name screen; CHANGE NAME is always there to edit it.
      {
        label: 'PLAY VS CPU',
        go: () =>
          loadSettings().playerName.trim()
            ? fadeTo(this, 'CharSelect')
            : fadeTo(this, 'NameEntry', { next: 'CharSelect' }),
      },
      { label: 'OPTIONS', go: () => fadeTo(this, 'Options') },
      { label: 'CONTROLS', go: () => fadeTo(this, 'Controls') },
      { label: 'PLAY ONLINE', go: () => fadeTo(this, 'Online') },
      { label: 'CONNECT PHONE', go: () => padHost.showOverlay(), stay: true },
      {
        label: loadSettings().playerName.trim() ? `CHANGE NAME (${displayName()})` : 'SET NAME',
        go: () => fadeTo(this, 'NameEntry', { next: 'Title' }),
      },
    ];
    let selected = 0;
    const texts = items.map((it, i) =>
      addText(this, cx, 386 + i * 23, it.label, {
        fontSize: i === 0 ? '26px' : '21px',
        fontStyle: 'bold',
        color: '#fff3d6',
        stroke: '#4e2a84',
        strokeThickness: 6,
      })
        .setOrigin(0.5)
        .setDepth(50)
        .setInteractive({ useHandCursor: true }),
    );
    const cursor = addText(this, 0, 0, '▶', {
      fontSize: '24px',
      color: '#ffffff',
      stroke: '#4e2a84',
      strokeThickness: 5,
    })
      .setOrigin(1, 0.5)
      .setDepth(50);
    this.tweens.add({ targets: cursor, alpha: 0.35, duration: 500, yoyo: true, repeat: -1 });
    const highlight = () => {
      texts.forEach((t, i) => {
        t.setColor(i === selected ? '#9fe0ff' : '#fff3d6').setFontSize(i === selected ? 26 : 21);
      });
      const t = texts[selected];
      cursor.setPosition(t.x - t.width / 2 - 14, t.y);
    };
    highlight();
    let chosen = false;
    const choose = () => {
      if (chosen || padHost.isOverlayOpen()) return;
      const it = items[selected] as { go: () => void; stay?: boolean };
      if (!it.stay) chosen = true;
      it.go();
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
        color: '#fff6dc',
        stroke: '#4e2a84',
        strokeThickness: 3,
      },
    )
      .setOrigin(0.5, 1)
      .setDepth(50);

    listenForDevCode(this, () => fadeTo(this, 'DevMenu'));
  }

  update(time: number, delta: number): void {
    this.backdrop?.update(time, delta);
  }
}
