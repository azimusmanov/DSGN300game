import type Phaser from 'phaser';

/**
 * Calm screen transitions: every scene fades in from black, and leaving one fades out
 * first. Camera fades only (no extra textures), so they cost nothing per frame.
 */
const leaving = new WeakSet<Phaser.Scene>();

export function fadeIn(scene: Phaser.Scene, ms = 380): void {
  leaving.delete(scene);
  scene.cameras.main.fadeIn(ms, 0, 0, 0);
}

export function fadeTo(scene: Phaser.Scene, key: string, data?: object, ms = 320): void {
  if (leaving.has(scene)) return;
  leaving.add(scene);
  const cam = scene.cameras.main;
  cam.fadeOut(ms, 0, 0, 0);
  cam.once('camerafadeoutcomplete', () => scene.scene.start(key, data));
}
