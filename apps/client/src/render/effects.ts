import Phaser from 'phaser';

/**
 * Hit sparks, block sparks, landing dust, screen shake. Purely cosmetic and
 * driven by engine events; nothing here feeds back into the simulation.
 */
export class Effects {
  constructor(private scene: Phaser.Scene) {}

  hitSpark(x: number, y: number, big: boolean): void {
    const color = big ? 0xffd23f : 0xffffff;
    const ring = this.scene.add
      .circle(x, y, big ? 14 : 9, color, 0.9)
      .setDepth(20)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: ring,
      scale: big ? 3 : 2.2,
      alpha: 0,
      duration: 220,
      onComplete: () => ring.destroy(),
    });
    const rays = big ? 10 : 6;
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + Math.random() * 0.4;
      const len = big ? 40 : 26;
      const ray = this.scene.add
        .rectangle(x, y, big ? 14 : 10, 3, color)
        .setRotation(ang)
        .setDepth(20)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.scene.tweens.add({
        targets: ray,
        x: x + Math.cos(ang) * len,
        y: y + Math.sin(ang) * len,
        alpha: 0,
        scaleX: 0.2,
        duration: 200 + Math.random() * 80,
        onComplete: () => ray.destroy(),
      });
    }
  }

  blockSpark(x: number, y: number): void {
    const shield = this.scene.add
      .star(x, y, 6, 6, 16, 0x7ff9ff, 0.9)
      .setDepth(20)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: shield,
      scale: 1.8,
      angle: 30,
      alpha: 0,
      duration: 180,
      onComplete: () => shield.destroy(),
    });
  }

  dust(x: number, y: number): void {
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const puff = this.scene.add.circle(x + dir * 8, y - 3, 4 + i, 0xd9c9ff, 0.6).setDepth(15);
        this.scene.tweens.add({
          targets: puff,
          x: x + dir * (20 + i * 10),
          y: y - 6 - i * 2,
          alpha: 0,
          scale: 1.6,
          duration: 300 + i * 60,
          onComplete: () => puff.destroy(),
        });
      }
    }
  }

  shake(strength: 'light' | 'heavy'): void {
    const cam = this.scene.cameras.main;
    if (strength === 'heavy') cam.shake(260, 0.012);
    else cam.shake(90, 0.004);
  }

  flashScreen(): void {
    this.scene.cameras.main.flash(120, 255, 255, 255, false);
  }
}
