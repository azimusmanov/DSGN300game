import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { qrCanvas } from '../net/qr';
import { addText } from './text';

export const GAME_URL = 'https://three-lives-dsgn300.fly.dev';

/**
 * Demo option (Options → QR IN FIGHTS): a small QR to the live game in the bottom-right
 * corner, below the floor line, so it never covers the HUD or the fighters.
 */
export function addFightQr(scene: Phaser.Scene): void {
  const key = 'fight-qr';
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, qrCanvas(GAME_URL, 2));
  const size = scene.textures.get(key).getSourceImage().width; // whole pixels per module
  const x = GAME_WIDTH - 10 - size;
  const y = GAME_HEIGHT - 10 - size;
  scene.add
    .rectangle(x - 3, y - 3, size + 6, size + 6, 0x0a0614, 0.75)
    .setOrigin(0)
    .setStrokeStyle(2, 0xb36bff, 0.9)
    .setDepth(55);
  scene.add.image(x, y, key).setOrigin(0).setDepth(56);
  addText(scene, x - 8, y + size - 4, 'SCAN TO PLAY\ntinyurl.com/dsgn300', {
    fontSize: '12px',
    color: '#ffffff',
    align: 'right',
    stroke: '#000000',
    strokeThickness: 4,
  })
    .setOrigin(1, 1)
    .setDepth(56);
}
