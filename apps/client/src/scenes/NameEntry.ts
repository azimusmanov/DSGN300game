import Phaser from 'phaser';
import { getStage } from '@three-lives/engine';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { addScreenOverlays, createMenuBackdrop, type Backdrop } from '../render/stages';
import { addText, addTitle, GRADIENTS } from '../render/text';
import { loadSettings, NAME_MAX, saveSettings } from '../settings';
import { fadeIn, fadeTo } from '../render/transition';
import { touch } from '../input/touch';

/** Type your name (the human player only; the CPU stays "CPU"). Shown on the HUD. */
export class NameEntryScene extends Phaser.Scene {
  private backdrop?: Backdrop;

  constructor() {
    super('NameEntry');
  }

  create(data?: { next?: string }): void {
    // Where ENTER goes: character select (playing), back to the title, or the online lobby.
    const next = data?.next ?? 'CharSelect';
    const back = next === 'Online' ? 'Online' : 'Title';
    fadeIn(this);
    const cx = GAME_WIDTH / 2;
    this.backdrop = createMenuBackdrop(this);
    addScreenOverlays(this);
    this.add.rectangle(cx, GAME_HEIGHT / 2, 640, 260, 0x0a0614, 0.85).setDepth(49);
    addTitle(this, cx, 170, 'ENTER YOUR NAME', 44, GRADIENTS.gold).setOrigin(0.5).setDepth(50);

    touch.setMode('keyboard');
    this.events.once('shutdown', () => touch.setMode('menu'));
    let name = loadSettings().playerName;
    const field = addText(this, cx, 265, '', {
      fontSize: '40px',
      color: '#7fffd4',
      stroke: '#000000',
      strokeThickness: 6,
    })
      .setOrigin(0.5)
      .setDepth(50);
    this.add.rectangle(cx, 295, 420, 3, 0x7fffd4).setDepth(50);
    addText(this, cx, 345, `A–Z, 0–9 (max ${NAME_MAX})   ENTER to continue   ESC back`, {
      fontSize: '14px',
      color: '#bbbbcc',
    })
      .setOrigin(0.5)
      .setDepth(50);
    let blink = true;
    const render = () => field.setText((name || '') + (blink ? '_' : ' '));
    this.time.addEvent({ delay: 400, loop: true, callback: () => ((blink = !blink), render()) });
    render();

    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        saveSettings({ playerName: name.trim() });
        fadeTo(this, next);
      } else if (e.key === 'Escape') fadeTo(this, back);
      else if (e.key === 'Backspace') name = name.slice(0, -1);
      else if (/^[a-z0-9 ]$/i.test(e.key) && name.length < NAME_MAX) name += e.key.toUpperCase();
      render();
    });
  }

  update(time: number, delta: number): void {
    this.backdrop?.update(time, delta);
  }
}
