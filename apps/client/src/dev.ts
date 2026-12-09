import Phaser from 'phaser';

/**
 * Hidden developer mode. Type the code on the title screen (each key within
 * 1.5 s of the last) to open the dev menu. Nothing on screen hints at it.
 */
const CODE = ['A', 'Z', 'A', 'Z'];
const MAX_GAP_MS = 1500;

export function listenForDevCode(scene: Phaser.Scene, onUnlock: () => void): void {
  let progress = 0;
  let last = 0;
  scene.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
    const now = scene.time.now;
    if (now - last > MAX_GAP_MS) progress = 0;
    last = now;
    const key = e.key.toUpperCase();
    if (key === CODE[progress]) progress++;
    else progress = key === CODE[0] ? 1 : 0;
    if (progress === CODE.length) {
      progress = 0;
      onUnlock();
    }
  });
}
