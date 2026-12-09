import Phaser from 'phaser';
import type { FighterState, MatchState, Projectile } from '@three-lives/engine';
import { getMove } from '@three-lives/engine';
import { Pool } from './pool';
import { fxKey } from './spriteManifest';

const DEPTH = 15;
/** Ghost copies trailing the Binary Blast (matrix streak). */
const BINARY_TRAIL = 2;
const MAX_BILLS = 18;

type Look = 'envelope' | 'binary' | 'c4' | 'cash' | 'ball' | 'generic';
function lookOf(characterId: string, move: string): Look {
  if (characterId === 'standard' && move === 'special1') return 'envelope';
  if (characterId === 'standard' && move === 'special2') return 'ball';
  if (characterId === 'pioneer' && move === 'special1') return 'binary';
  if (characterId === 'pioneer' && move === 'special2') return 'cash';
  if (characterId === 'sidequest' && move === 'special1') return 'c4';
  return 'generic';
}

type Gfx = Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle;

interface View {
  look: Look;
  main?: Gfx;
  trail: Gfx[];
  ring?: Phaser.GameObjects.Ellipse;
  bills: Gfx[];
  billsMade: number;
  struck: boolean;
}

/**
 * Draws projectiles and area strikes from MatchState.projectiles, plus the Side Quest
 * sound forcefield (an attack hitbox, not a projectile). Reads state only.
 *
 * All objects come from pools and are reused (no create/destroy per special), and
 * update() allocates nothing per frame besides the first sighting of a projectile.
 * If an fx PNG is missing it draws simple shapes instead.
 */
export class ProjectileView {
  private views = new Map<number, View>();
  private pools = new Map<string, Pool<Gfx>>();
  private rings: Pool<Phaser.GameObjects.Ellipse>;
  private waves: (Gfx | null)[] = [null, null];
  private seen = new Set<number>();

  constructor(private scene: Phaser.Scene) {
    this.rings = new Pool(() => scene.add.ellipse(0, 0, 60, 16, 0x000000, 0.3).setDepth(DEPTH - 1));
    this.rings.warm(2);
    this.pool('envelope').warm(1);
    this.pool('binary').warm(1 + BINARY_TRAIL);
    this.pool('c4').warm(1);
    this.makeBall();
    this.pool('basketball').warm(1);
    this.pool('explosion').warm(1);
    this.pool('bill').warm(MAX_BILLS);
  }

  /** Basketball (Sunday Hoops): drawn once into a texture unless a PNG exists. */
  private makeBall(): void {
    const key = fxKey('basketball');
    if (this.scene.textures.exists(key)) return;
    const r = 15;
    const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xe8742a, 1).fillCircle(r + 1, r + 1, r);
    g.lineStyle(2, 0x2a1408, 1).strokeCircle(r + 1, r + 1, r);
    g.lineBetween(1, r + 1, 2 * r + 1, r + 1);
    g.lineBetween(r + 1, 1, r + 1, 2 * r + 1);
    g.beginPath();
    g.arc(r + 1 - r * 1.1, r + 1, r * 0.95, -0.9, 0.9);
    g.strokePath();
    g.beginPath();
    g.arc(r + 1 + r * 1.1, r + 1, r * 0.95, Math.PI - 0.9, Math.PI + 0.9);
    g.strokePath();
    g.fillStyle(0xffffff, 0.35).fillCircle(r - 4, r - 5, 4);
    g.generateTexture(key, 2 * r + 2, 2 * r + 2);
    g.destroy();
  }

  /** One pool per effect image (falls back to a colored box if the PNG is missing). */
  private pool(name: string): Pool<Gfx> {
    let p = this.pools.get(name);
    if (!p) {
      const key = fxKey(name);
      const color =
        name === 'binary' || name === 'bill'
          ? 0x39ff88
          : name === 'explosion'
            ? 0xffa500
            : 0xdddddd;
      p = new Pool<Gfx>(() =>
        this.scene.textures.exists(key)
          ? this.scene.add.image(0, 0, key).setDepth(DEPTH)
          : this.scene.add.rectangle(0, 0, 28, 18, color).setDepth(DEPTH),
      );
      this.pools.set(name, p);
    }
    return p;
  }

  private create(p: Projectile, state: MatchState): View {
    const look = lookOf(state.fighters[p.owner].characterId, p.move);
    const v: View = { look, trail: [], bills: [], billsMade: 0, struck: false };
    const ground = p.y + p.h / 2;
    if (look === 'envelope') v.main = this.pool('envelope').get().setScale(0.85);
    else if (look === 'binary') {
      v.main = this.pool('binary').get().setScale(1.05);
      for (let i = 0; i < BINARY_TRAIL; i++)
        v.trail.push(
          this.pool('binary')
            .get()
            .setScale(0.6 - i * 0.12),
        );
    } else if (look === 'c4') {
      v.main = this.pool('c4').get().setScale(0.7);
      v.ring = this.rings.get();
      v.ring.setPosition(p.x, ground).setSize(p.w, 16).setFillStyle(0xff2a2a, 0.22);
      v.ring.setStrokeStyle(2, 0xff2a2a, 0.8);
    } else if (look === 'ball') {
      v.main = this.pool('basketball').get().setScale(1);
    } else if (look === 'cash') {
      v.ring = this.rings.get();
      v.ring.setPosition(p.x, ground).setSize(p.w, 14).setFillStyle(0x000000, 0.35);
      v.ring.setStrokeStyle(2, 0x39ff88, 0.8);
    } else v.main = this.pool('generic').get();
    return v;
  }

  private release(v: View): void {
    const name =
      v.look === 'envelope'
        ? 'envelope'
        : v.look === 'binary'
          ? 'binary'
          : v.look === 'c4'
            ? 'c4'
            : v.look === 'ball'
              ? 'basketball'
              : 'generic';
    if (v.main) this.pool(name).release(v.main);
    for (const t of v.trail) this.pool('binary').release(t);
    for (const b of v.bills) this.pool('bill').release(b);
    if (v.ring) this.rings.release(v.ring);
  }

  update(state: MatchState): void {
    this.seen.clear();
    for (const p of state.projectiles) {
      this.seen.add(p.id);
      let v = this.views.get(p.id);
      if (!v) {
        v = this.create(p, state);
        this.views.set(p.id, v);
      }
      this.draw(p, v, state.tick);
    }
    for (const [id, v] of this.views)
      if (!this.seen.has(id)) {
        if ((v.look === 'c4' || v.look === 'ball') && !v.struck && v.main)
          this.explode(v.main.x, v.main.y);
        this.release(v);
        this.views.delete(id);
      }
    this.drawWave(state.fighters[0], 0);
    this.drawWave(state.fighters[1], 1);
  }

  private draw(p: Projectile, v: View, tick: number): void {
    const flip = p.facing === -1;
    const main = v.main;
    if (v.look === 'envelope' && main) {
      main.setPosition(p.x, p.y + Math.sin(p.age / 3) * 2);
      if (main instanceof Phaser.GameObjects.Image) main.setFlipX(flip);
    } else if (v.look === 'binary' && main) {
      // Thrown 1s and 0s: a streak of fading copies; the whole thing fades out over
      // the last 40% of its range (medium range, then gone).
      const t = p.range > 0 ? p.traveled / p.range : 0;
      const fade = t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4);
      main.setPosition(p.x, p.y).setAlpha(fade * (tick % 4 < 2 ? 1 : 0.8));
      if (main instanceof Phaser.GameObjects.Image) main.setFlipX(flip);
      v.trail.forEach((g, i) => {
        const back = (i + 1) * 26 * (p.facing === 1 ? 1 : -1);
        const jitter = ((tick + i * 3) % 6) - 3;
        g.setPosition(p.x - back, p.y + jitter).setAlpha(fade * (0.45 - i * 0.18));
        if (g instanceof Phaser.GameObjects.Image) g.setFlipX(flip);
      });
    } else if (v.look === 'c4' && main) {
      // Lob from the hand to the target in ~20 ticks, then sit and blink until he detonates it.
      const flight = Math.min(20, p.delay);
      const t = Math.min(1, p.age / flight);
      const groundY = p.y + p.h / 2 - 8;
      const x = Phaser.Math.Linear(p.originX, p.x, t);
      const y = Phaser.Math.Linear(p.originY, groundY, t) - Math.sin(t * Math.PI) * 90;
      main.setPosition(x, y).setRotation(t < 1 ? t * 6 : 0);
      const blink = t >= 1 && Math.floor(p.age / 3) % 2 === 0;
      v.ring?.setAlpha(t >= 1 ? (blink ? 1 : 0.4) : 0.3);
      if (p.age >= p.delay && !v.struck) {
        v.struck = true;
        main.setVisible(false);
        this.explode(p.x, p.y);
      }
    } else if (v.look === 'ball' && main) {
      // Dribbled through the air: bounces along its path, spinning, then explodes.
      const bounce = Math.abs(Math.sin(p.age / 6)) * 34;
      main.setPosition(p.x, p.y + 22 - bounce).setRotation((p.age / 4) * p.facing);
    } else if (v.look === 'cash') {
      // Telegraph shadow grows; bills start falling from the top of the screen so the
      // rain arrives exactly when the strike goes live.
      const bottom = p.y + p.h / 2;
      const pre = Math.min(1, p.age / Math.max(1, p.delay));
      v.ring?.setScale(0.4 + pre * 0.6, 1).setAlpha(0.5 + 0.5 * pre);
      const fallSpeed = 24;
      const leadTicks = Math.ceil(Math.max(0, bottom - 40) / fallSpeed);
      const k = p.age - (p.delay - leadTicks);
      if (k >= 0 && k % 2 === 0 && v.billsMade < MAX_BILLS) {
        const r = ((p.id * 37 + v.billsMade * 53) % 100) / 100 - 0.5;
        const b = this.pool('bill').get().setScale(0.6);
        b.setPosition(p.x + r * p.w, -20 - (v.billsMade % 3) * 30);
        v.bills.push(b);
        v.billsMade++;
      }
      for (let i = 0; i < v.bills.length; i++) {
        const b = v.bills[i];
        b.y = Math.min(bottom - 6, b.y + fallSpeed);
        b.rotation = Math.sin((p.age + i * 5) / 3) * 0.6;
        if (b.y >= bottom - 6) b.setAlpha(Math.max(0, b.alpha - 0.08));
      }
    } else if (main) main.setPosition(p.x, p.y);
  }

  private explode(x: number, y: number): void {
    const pool = this.pool('explosion');
    const boom = pool
      .get()
      .setDepth(DEPTH + 2)
      .setPosition(x, y)
      .setScale(0.6);
    this.scene.tweens.add({
      targets: boom,
      scale: 1.8,
      alpha: 0,
      duration: 380,
      ease: 'Cubic.easeOut',
      onComplete: () => pool.release(boom),
    });
    this.scene.cameras.main.shake(180, 0.012);
  }

  /** IAMTHEMUSIC: draw the sound forcefield over the move's active hitbox, in front of him. */
  private drawWave(f: FighterState, i: number): void {
    const move = f.state === 'attack' ? getMove(f.characterId, f.move) : null;
    const active =
      !!move?.destroysProjectiles &&
      f.stateFrame >= move.startup &&
      f.stateFrame < move.startup + move.active;
    let w = this.waves[i];
    if (!active || !move) {
      w?.setVisible(false);
      return;
    }
    if (!w) {
      w = this.pool('wave')
        .get()
        .setDepth(DEPTH + 1);
      this.waves[i] = w;
    }
    const hb = move.hitbox;
    const t = (f.stateFrame - move.startup) / move.active;
    const cx = f.x + f.facing * (hb.x + hb.w / 2 + t * 14);
    w.setVisible(true)
      .setPosition(cx, f.y + hb.y + hb.h / 2)
      .setAlpha(1 - t * 0.6)
      .setScale(1.35 + t * 0.45);
    if (w instanceof Phaser.GameObjects.Image) w.setFlipX(f.facing === -1);
  }
}
