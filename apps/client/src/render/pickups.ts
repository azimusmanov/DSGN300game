import Phaser from 'phaser';
import type { MatchState, Pickup } from '@three-lives/engine';
import { POWERUP_ITEMS, POWERUP_SPAWN } from '@three-lives/engine';
import { Pool } from './pool';

export const pickupKey = (kind: string) => `pickup:${kind}`;
const DEPTH = 14;

/**
 * Draws power-ups (bobbing, with a soft glow; blinking before they vanish) and an aura on
 * fighters with an active buff. Reads state only; all objects are pooled.
 */
export class PickupView {
  private views = new Map<
    number,
    { img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Arc }
  >();
  private imgs: Pool<Phaser.GameObjects.Image>;
  private glows: Pool<Phaser.GameObjects.Arc>;
  private auras: Phaser.GameObjects.Ellipse[];
  private seen = new Set<number>();

  constructor(private scene: Phaser.Scene) {
    this.imgs = new Pool(() => scene.add.image(0, 0, '__WHITE').setDepth(DEPTH));
    this.glows = new Pool(() =>
      scene.add
        .circle(0, 0, 26, 0xfff2a8, 0.35)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(DEPTH - 1),
    );
    this.imgs.warm(2);
    this.glows.warm(2);
    this.auras = [0, 1].map(() =>
      scene.add
        .ellipse(0, 0, 70, 100, 0xffffff, 0.18)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(8)
        .setVisible(false),
    );
  }

  update(state: MatchState): void {
    this.seen.clear();
    for (const p of state.pickups ?? []) {
      this.seen.add(p.id);
      let v = this.views.get(p.id);
      if (!v) {
        const img = this.imgs.get();
        const key = pickupKey(p.kind);
        if (this.scene.textures.exists(key)) img.setTexture(key).clearTint();
        else img.setTexture('__WHITE').setDisplaySize(28, 28).setTint(0xffd23f);
        // Reverse (bad) items glow red so they read as a warning; good ones glow gold.
        const glow = this.glows
          .get()
          .setFillStyle(POWERUP_ITEMS[p.kind]?.bad ? 0xff2a3c : 0xfff2a8, 0.35);
        v = { img, glow };
        this.views.set(p.id, v);
      }
      this.draw(p, v, state.tick);
    }
    for (const [id, v] of this.views)
      if (!this.seen.has(id)) {
        this.imgs.release(v.img);
        this.glows.release(v.glow);
        this.views.delete(id);
      }
    state.fighters.forEach((f, i) => {
      const a = this.auras[i];
      // Aura color per active buff: Claude orange, Pre-workout red, Diet Coke silver, matcha green.
      const color =
        f.dotTicks > 0
          ? 0xff3cac
          : f.speedTicks > 0 && f.speedMult < 1
            ? 0x8a8aa0
            : f.powerTicks > 0
              ? 0xff2a2a
              : f.damageTicks > 0
                ? 0xff8a3d
                : f.defenseTicks > 0
                  ? 0xdfe8ff
                  : f.crouchHealTicks > 0
                    ? 0x7cff6b
                    : f.speedTicks > 0
                      ? 0x7fe3ff
                      : -1;
      if (color < 0) {
        a.setVisible(false);
        return;
      }
      const left = Math.max(
        f.damageTicks,
        f.speedTicks,
        f.defenseTicks,
        f.crouchHealTicks,
        f.powerTicks,
        f.dotTicks,
      );
      const pulse = 0.14 + 0.08 * Math.sin(state.tick / 5);
      a.setVisible(left > 90 || Math.floor(state.tick / 6) % 2 === 0)
        .setPosition(f.x, f.y - 42)
        .setFillStyle(color, pulse);
    });
  }

  private draw(
    p: Pickup,
    v: { img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Arc },
    tick: number,
  ): void {
    const bob = p.grounded ? Math.sin((tick + p.id * 7) / 9) * 3 : 0;
    const y = p.y - POWERUP_SPAWN.size / 2 - 4 + bob;
    const fading = POWERUP_SPAWN.lifetime - p.age < 120;
    const visible = !fading || Math.floor(tick / 5) % 2 === 0;
    v.img.setPosition(p.x, y).setVisible(visible);
    v.glow
      .setPosition(p.x, y)
      .setVisible(visible)
      .setScale(1 + 0.12 * Math.sin(tick / 7));
  }
}
