import Phaser from 'phaser';
import { Pool } from './pool';
import { FONT } from '../config';

/**
 * Hit sparks, block sparks, landing dust, screen shake. Purely cosmetic and
 * driven by engine events; nothing here feeds back into the simulation.
 *
 * Every particle comes from a pool and goes back when its tween ends, so a long
 * match creates a fixed set of objects instead of hundreds per minute.
 */
export class Effects {
  private rings: Pool<Phaser.GameObjects.Arc>;
  private rays: Pool<Phaser.GameObjects.Rectangle>;
  private stars: Pool<Phaser.GameObjects.Star>;
  private puffs: Pool<Phaser.GameObjects.Arc>;
  private texts: Pool<Phaser.GameObjects.Text>;

  constructor(private scene: Phaser.Scene) {
    const add = scene.add;
    this.rings = new Pool(() =>
      add.circle(0, 0, 10, 0xffffff, 0.9).setDepth(20).setBlendMode(Phaser.BlendModes.ADD),
    );
    this.rays = new Pool(() =>
      add.rectangle(0, 0, 10, 3, 0xffffff).setDepth(20).setBlendMode(Phaser.BlendModes.ADD),
    );
    this.stars = new Pool(() =>
      add.star(0, 0, 6, 6, 16, 0x7ff9ff, 0.9).setDepth(20).setBlendMode(Phaser.BlendModes.ADD),
    );
    this.puffs = new Pool(() => add.circle(0, 0, 4, 0xd9c9ff, 0.6).setDepth(15));
    this.texts = new Pool(() =>
      add
        .text(0, 0, '', {
          fontFamily: FONT,
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#d7263d',
          strokeThickness: 5,
          resolution: 2,
        })
        .setOrigin(0.5)
        .setDepth(30),
    );
    this.rings.warm(4);
    this.rays.warm(20);
    this.stars.warm(2);
    this.puffs.warm(12);
    this.texts.warm(2);
  }

  hitSpark(x: number, y: number, big: boolean): void {
    const color = big ? 0xffd23f : 0xffffff;
    const ring = this.rings.get();
    ring
      .setPosition(x, y)
      .setRadius(big ? 14 : 9)
      .setFillStyle(color, 0.9);
    this.scene.tweens.add({
      targets: ring,
      scale: big ? 3 : 2.2,
      alpha: 0,
      duration: 220,
      onComplete: () => this.rings.release(ring),
    });
    const n = big ? 10 : 6;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const len = big ? 40 : 26;
      const ray = this.rays.get();
      ray
        .setPosition(x, y)
        .setSize(big ? 14 : 10, 3)
        .setFillStyle(color)
        .setRotation(ang);
      this.scene.tweens.add({
        targets: ray,
        x: x + Math.cos(ang) * len,
        y: y + Math.sin(ang) * len,
        alpha: 0,
        scaleX: 0.2,
        duration: 200 + Math.random() * 80,
        onComplete: () => this.rays.release(ray),
      });
    }
  }

  blockSpark(x: number, y: number): void {
    const shield = this.stars.get();
    shield.setPosition(x, y).setAngle(0);
    this.scene.tweens.add({
      targets: shield,
      scale: 1.8,
      angle: 30,
      alpha: 0,
      duration: 180,
      onComplete: () => this.stars.release(shield),
    });
  }

  dust(x: number, y: number): void {
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const puff = this.puffs.get();
        puff
          .setPosition(x + dir * 8, y - 3)
          .setRadius(4 + i)
          .setAlpha(0.6);
        this.scene.tweens.add({
          targets: puff,
          x: x + dir * (20 + i * 10),
          y: y - 6 - i * 2,
          alpha: 0,
          scale: 1.6,
          duration: 300 + i * 60,
          onComplete: () => this.puffs.release(puff),
        });
      }
    }
  }

  /** "2 HITS" / "3 HIT COMBO!" popup near where the combo landed. */
  comboText(x: number, y: number, hits: number): void {
    const big = hits >= 3;
    const t = this.texts.get();
    t.setText(big ? `${hits} HIT COMBO!` : `${hits} HITS`)
      .setFontSize(big ? 26 : 20)
      .setColor(big ? '#ffd23f' : '#ffffff')
      .setPosition(x, y - 30)
      .setScale(1.6);
    this.scene.tweens.add({ targets: t, scale: 1, duration: 140, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: t,
      y: y - 60,
      alpha: 0,
      delay: 450,
      duration: 400,
      onComplete: () => this.texts.release(t),
    });
  }

  /** A short floating label, e.g. "CLAUDE! +50% DAMAGE" on a power-up pickup. */
  labelText(x: number, y: number, label: string, color = '#7fffd4'): void {
    const t = this.texts.get();
    t.setText(label).setFontSize(18).setColor(color).setPosition(x, y).setScale(1.3);
    this.scene.tweens.add({ targets: t, scale: 1, duration: 140, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: t,
      y: y - 40,
      alpha: 0,
      delay: 700,
      duration: 500,
      onComplete: () => this.texts.release(t),
    });
  }

  /** Expanding ring for the Spotify bass drop. */
  shockRing(x: number, y: number): void {
    const ring = this.rings.get();
    ring.setPosition(x, y).setRadius(30).setFillStyle(0x1ed760, 0.45);
    this.scene.tweens.add({
      targets: ring,
      scale: 5.5,
      alpha: 0,
      duration: 420,
      ease: 'Cubic.easeOut',
      onComplete: () => this.rings.release(ring),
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
