import Phaser from 'phaser';
import { FONT } from '../config';

/** Crisp text helper: renders at device-pixel resolution so it stays sharp when the canvas scales. */
export function addText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  style: Phaser.Types.GameObjects.Text.TextStyle = {},
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, {
    fontFamily: FONT,
    color: '#ffffff',
    resolution: Math.min(3, Math.max(2, window.devicePixelRatio || 1)),
    ...style,
  });
}
