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

  /** "2 HITS" / "3 HIT COMBO!" popup near where the combo landed. */
  comboText(x: number, y: number, hits: number): void {
    const label = hits >= 3 ? `${hits} HIT COMBO!` : `${hits} HITS`;
    const t = this.scene.add
      .text(x, y - 30, label, {
        fontFamily: '"Courier New", monospace',
        fontSize: hits >= 3 ? '26px' : '20px',
        fontStyle: 'bold',
        color: hits >= 3 ? '#ffd23f' : '#ffffff',
        stroke: '#d7263d',
        strokeThickness: 5,
        resolution: 2,
      })
      .setOrigin(0.5)
      .setDepth(30)
      .setScale(1.6);
    this.scene.tweens.add({ targets: t, scale: 1, duration: 140, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: t,
      y: y - 60,
      alpha: 0,
      delay: 450,
      duration: 400,
      onComplete: () => t.destroy(),
    });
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
