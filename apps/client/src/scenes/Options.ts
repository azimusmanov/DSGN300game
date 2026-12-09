import Phaser from 'phaser';
import { getStage } from '@three-lives/engine';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { addScreenOverlays, createMenuBackdrop, type Backdrop } from '../render/stages';
import { addText, addTitle, GRADIENTS } from '../render/text';
import { loadSettings, saveSettings, type Frequency } from '../settings';
import { fadeIn, fadeTo } from '../render/transition';
import { addControlsOverlay } from '../render/controls';

const FREQS: Frequency[] = ['low', 'normal', 'high'];

/** OPTIONS: power-ups on/off and how often they drop. Saved in localStorage. */
export class OptionsScene extends Phaser.Scene {
  private backdrop?: Backdrop;

  constructor() {
    super('Options');
  }

  create(): void {
    fadeIn(this);
    addControlsOverlay(this);
    const cx = GAME_WIDTH / 2;
    this.backdrop = createMenuBackdrop(this);
    addScreenOverlays(this);
    this.add.rectangle(cx, GAME_HEIGHT / 2 + 10, 640, 300, 0x0a0614, 0.85).setDepth(49);
    addTitle(this, cx, 110, 'OPTIONS', 52, GRADIENTS.neon).setOrigin(0.5).setDepth(50);

    let s = loadSettings();
    let row = 0;
    const rows = [
      {
        label: 'POWER-UPS',
        value: () => (s.powerups ? 'ON' : 'OFF'),
        change: () => (s = saveSettings({ powerups: !s.powerups })),
      },
      {
        label: 'DROP RATE',
        value: () => s.frequency.toUpperCase(),
        change: (d: number) =>
          (s = saveSettings({
            frequency: FREQS[(FREQS.indexOf(s.frequency) + d + FREQS.length) % FREQS.length],
          })),
      },
      {
        label: 'QR IN FIGHTS (DEMO)',
        value: () => (s.fightQr ? 'ON' : 'OFF'),
        change: () => (s = saveSettings({ fightQr: !s.fightQr })),
      },
      { label: 'BACK', value: () => '', change: () => fadeTo(this, 'Title') },
    ];
    const texts = rows.map((_, i) =>
      addText(this, cx, 200 + i * 50, '', {
        fontSize: '28px',
        stroke: '#000000',
        strokeThickness: 5,
      })
        .setOrigin(0.5)
        .setDepth(50)
        .setInteractive({ useHandCursor: true }),
    );
    addText(this, cx, 400, '↑/↓ choose   ←/→ or ENTER change   ESC back', {
      fontSize: '14px',
      color: '#bbbbcc',
    })
      .setOrigin(0.5)
      .setDepth(50);
    const render = () =>
      rows.forEach((r, i) => {
        const v = r.value();
        const sel = i === row;
        texts[i]
          .setText(`${sel ? '▶ ' : '  '}${r.label}${v ? `   ◀ ${v} ▶` : ''}`)
          .setColor(sel ? '#ffd23f' : '#ffffff')
          .setAlpha(i === 1 && !s.powerups ? 0.45 : 1);
      });
    render();
    const kb = this.input.keyboard;
    const move = (d: number) => {
      row = (row + d + rows.length) % rows.length;
      render();
    };
    const change = (d: number) => {
      rows[row].change(d);
      if (this.scene.isActive()) render();
    };
    kb?.on('keydown-UP', () => move(-1));
    kb?.on('keydown-W', () => move(-1));
    kb?.on('keydown-DOWN', () => move(1));
    kb?.on('keydown-S', () => move(1));
    kb?.on('keydown-LEFT', () => change(-1));
    kb?.on('keydown-RIGHT', () => change(1));
    kb?.on('keydown-ENTER', () => change(1));
    kb?.once('keydown-ESC', () => fadeTo(this, 'Title'));
    texts.forEach((t, i) =>
      t.on('pointerdown', () => {
        row = i;
        change(1);
      }),
    );
  }

  update(time: number, delta: number): void {
    this.backdrop?.update(time, delta);
  }
}
