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
import { qrCanvas } from '../net/qr';

/** "PRESS START" screen: logo + the three lives standing side by side. */
export class TitleScene extends Phaser.Scene {
  private backdrop?: Backdrop;

  constructor() {
    super('Title');
  }

  create(): void {
    fadeIn(this);
    addControlsOverlay(this, { hideControlsButton: true });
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
      { label: 'PLAY ONLINE', go: () => fadeTo(this, 'Online') },
      { label: 'CONTROLS', go: () => fadeTo(this, 'Controls') },
      { label: 'OPTIONS', go: () => fadeTo(this, 'Options') },
    ];
    let selected = 0;
    const texts = items.map((it, i) =>
      addText(this, cx, 392 + i * 24, it.label, {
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
      if (chosen || padHost.isOverlayOpen() || joinOpen()) return;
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

    addText(this, cx, GAME_HEIGHT - 12, '3 lives, 1 fight', {
      fontSize: '13px',
      color: '#fff6dc',
      stroke: '#4e2a84',
      strokeThickness: 3,
    })
      .setOrigin(0.5, 1)
      .setDepth(50);

    // The player's name floats under the tagline; click it or press N to change it.
    const hasName = !!loadSettings().playerName.trim();
    const nameTag = addText(this, cx - 12, 172, hasName ? displayName() : 'SET NAME', {
      fontSize: '18px',
      color: '#9fe0ff',
      stroke: '#2a1550',
      strokeThickness: 5,
    })
      .setOrigin(0.5)
      .setDepth(55)
      .setInteractive({ useHandCursor: true });
    // A drawn pixel pencil (the UI font has no ✎ glyph, so the character came out as a blob).
    if (!this.textures.exists('ui-pencil')) {
      const P = 2;
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      // 11x11 pixel pencil, tip bottom-left: o outline, p eraser, l band, y body, w wood, k lead.
      const MAP = [
        '.......ooo.',
        '......oppPo',
        '.....olpppo',
        '....oyllpo.',
        '...oyyyllo.',
        '..oyyyyyo..',
        '.owyyyyo...',
        '.owwyyo....',
        'okwwwo.....',
        'okkoo......',
        'ooo........',
      ];
      const COL: Record<string, number> = {
        o: 0x2a1550,
        p: 0xff8fb1,
        P: 0xffc2d6,
        l: 0xcbb8ff,
        y: 0xffd23f,
        w: 0xf3c98b,
        k: 0x3a3a4a,
      };
      MAP.forEach((row, y) =>
        [...row].forEach((c, x) => {
          if (COL[c] !== undefined) g.fillStyle(COL[c], 1).fillRect(x * P, y * P, P, P);
        }),
      );
      g.generateTexture('ui-pencil', 11 * P, 11 * P);
      g.destroy();
    }
    const pencil = this.add
      .image(nameTag.x + nameTag.width / 2 + 14, 171, 'ui-pencil')
      .setOrigin(0.5)
      .setDepth(55)
      .setInteractive({ useHandCursor: true });
    this.tweens.add({
      targets: [nameTag, pencil],
      y: '+=6',
      duration: 1300,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    const editName = () => {
      if (chosen || padHost.isOverlayOpen() || joinOpen()) return;
      chosen = true;
      fadeTo(this, 'NameEntry', { next: 'Title' });
    };
    nameTag.on('pointerdown', editName);
    pencil.on('pointerdown', editName);
    kb?.on('keydown-N', editName);

    // JOIN GAME: a big QR for the live game so people can play on their own device.
    const JOIN_URL = 'https://three-lives-dsgn300.fly.dev/';
    let joinEl: HTMLDivElement | null = null;
    const joinOpen = () => !!joinEl;
    const closeJoin = () => {
      joinEl?.remove();
      joinEl = null;
    };
    const openJoin = () => {
      if (joinEl || padHost.isOverlayOpen()) return;
      const el = document.createElement('div');
      Object.assign(el.style, {
        position: 'fixed',
        inset: '0',
        background: 'rgba(7,4,15,0.88)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '14px',
        zIndex: '1000',
        font: '22px "VCR OSD Mono", monospace',
        color: '#fff3d6',
        cursor: 'pointer',
      });
      const h = document.createElement('div');
      h.textContent = 'PLAY ON YOUR OWN DEVICE';
      h.style.color = '#9fe0ff';
      const qr = qrCanvas(JOIN_URL, 10);
      Object.assign(qr.style, {
        width: 'min(62vh, 80vw)',
        height: 'min(62vh, 80vw)',
        imageRendering: 'pixelated',
        background: '#fff',
        borderRadius: '10px',
      });
      const link = document.createElement('div');
      link.textContent = 'tinyurl.com/dsgn300';
      link.style.fontSize = '26px';
      const hint = document.createElement('div');
      hint.textContent = 'scan with your phone camera  ·  click / ESC to close';
      Object.assign(hint.style, { fontSize: '14px', color: '#cbb8ff' });
      el.append(h, qr, link, hint);
      el.addEventListener('click', closeJoin);
      document.body.appendChild(el);
      joinEl = el;
    };
    const onEsc = (e: KeyboardEvent) => {
      if (joinEl && (e.key === 'Escape' || e.key === 'Enter')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeJoin();
      }
    };
    window.addEventListener('keydown', onEsc, true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('keydown', onEsc, true);
      closeJoin();
    });
    // Side button (left) + J key.
    const jx = 14;
    const jy = GAME_HEIGHT - 96;
    const jbg = this.add.graphics().setDepth(55);
    jbg.fillStyle(0x1e6f8a, 0.95).fillRoundedRect(jx, jy, 190, 46, 10);
    jbg.lineStyle(3, 0x9fe0ff, 1).strokeRoundedRect(jx, jy, 190, 46, 10);
    addText(this, jx + 95, jy + 23, 'JOIN GAME [J]', {
      fontSize: '15px',
      color: '#ffffff',
      stroke: '#0b2a36',
      strokeThickness: 3,
    })
      .setOrigin(0.5)
      .setDepth(56);
    this.add
      .zone(jx, jy, 190, 46)
      .setOrigin(0)
      .setDepth(57)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', openJoin);
    kb?.on('keydown-J', openJoin);

    listenForDevCode(this, () => fadeTo(this, 'DevMenu'));
  }

  update(time: number, delta: number): void {
    this.backdrop?.update(time, delta);
  }
}
