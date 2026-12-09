import Phaser from 'phaser';
import { drawControlsPanel } from '../render/controls';
import { addScreenOverlays, createMenuBackdrop, type Backdrop } from '../render/stages';
import { fadeIn, fadeTo } from '../render/transition';

/** CONTROLS screen from the main menu: every input as key caps. ESC / ENTER: back. */
export class ControlsScene extends Phaser.Scene {
  private backdrop?: Backdrop;

  constructor() {
    super('Controls');
  }

  create(): void {
    fadeIn(this);
    this.backdrop = createMenuBackdrop(this);
    addScreenOverlays(this);
    drawControlsPanel(this, 50, 'CONTROLS', 'ESC / ENTER: BACK');
    const back = () => fadeTo(this, 'Title');
    this.input.keyboard?.once('keydown-ESC', back);
    this.input.keyboard?.once('keydown-ENTER', back);
    this.input.once('pointerdown', back);
  }

  update(time: number, delta: number): void {
    this.backdrop?.update(time, delta);
  }
}
