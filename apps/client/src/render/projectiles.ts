import Phaser from 'phaser';
import type { FighterState, MatchState, Projectile } from '@three-lives/engine';
import { getMove } from '@three-lives/engine';
import { fxKey } from './spriteManifest';

const DEPTH = 15;

/** Which art each special uses (by character + move). */
type Look = 'envelope' | 'binary' | 'c4' | 'cash' | 'generic';
function lookOf(characterId: string, move: string): Look {
  if (characterId === 'standard' && move === 'special1') return 'envelope';
  if (characterId === 'pioneer' && move === 'special1') return 'binary';
  if (characterId === 'pioneer' && move === 'special2') return 'cash';
  if (characterId === 'sidequest' && move === 'special1') return 'c4';
  return 'generic';
}

interface View {
  objs: Phaser.GameObjects.GameObject[];
  main?: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle;
  ring?: Phaser.GameObjects.Ellipse;
  bills?: Phaser.GameObjects.Image[];
  look: Look;
  struck: boolean;
}

/**
 * Draws projectiles and area strikes from MatchState.projectiles, plus the Side Quest
 * sound forcefield (an attack hitbox, not a projectile). Reads state only; if an fx PNG
 * is missing it draws simple shapes instead.
 */
export class ProjectileView {
  private views = new Map<number, View>();
  private waves: (Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse | null)[] = [null, null];

  constructor(private scene: Phaser.Scene) {}

  private img(name: string, x: number, y: number, fallbackColor: number, w = 30, h = 20) {
    const key = fxKey(name);
    if (this.scene.textures.exists(key)) return this.scene.add.image(x, y, key).setDepth(DEPTH);
    return this.scene.add.rectangle(x, y, w, h, fallbackColor).setDepth(DEPTH);
  }

  private create(p: Projectile, state: MatchState): View {
    const owner = state.fighters[p.owner];
    const look = lookOf(owner.characterId, p.move);
    const v: View = { objs: [], look, struck: false };
    if (look === 'envelope') v.main = this.img('envelope', p.x, p.y, 0xffffff, 34, 22);
    else if (look === 'binary') v.main = this.img('binary', p.x, p.y, 0x39ff88, 60, 28);
    else if (look === 'c4') {
      v.ring = this.scene.add
        .ellipse(p.x, p.y + p.h / 2, p.w, 16, 0xff2a2a, 0.22)
        .setStrokeStyle(2, 0xff2a2a, 0.8)
        .setDepth(DEPTH - 1);
      v.main = this.img('c4', p.originX, p.originY, 0x777777, 26, 18);
    } else if (look === 'cash') {
      v.ring = this.scene.add
        .ellipse(p.x, p.y + p.h / 2, p.w, 14, 0x000000, 0.35)
        .setStrokeStyle(2, 0x39ff88, 0.8)
        .setDepth(DEPTH - 1);
      v.bills = [];
    } else v.main = this.img('generic', p.x, p.y, 0xffd23f, p.w, p.h);
    if (v.main) v.objs.push(v.main);
    if (v.ring) v.objs.push(v.ring);
    return v;
  }

  private destroy(v: View): void {
    for (const o of v.objs) o.destroy();
    for (const b of v.bills ?? []) b.destroy();
  }

  update(state: MatchState): void {
    const live = new Set<number>();
    for (const p of state.projectiles ?? []) {
      live.add(p.id);
      let v = this.views.get(p.id);
      if (!v) {
        v = this.create(p, state);
        this.views.set(p.id, v);
      }
      this.draw(p, v, state.tick);
    }
    for (const [id, v] of this.views)
      if (!live.has(id)) {
        if (v.look === 'c4' && !v.struck) this.explode(v.main?.x ?? 0, v.main?.y ?? 0);
        this.destroy(v);
        this.views.delete(id);
      }
    state.fighters.forEach((f, i) => this.drawWave(f, i));
  }

  private draw(p: Projectile, v: View, tick: number): void {
    const flip = p.facing === -1;
    if (v.look === 'envelope' && v.main) {
      v.main.setPosition(p.x, p.y + Math.sin(p.age / 3) * 2);
      if (v.main instanceof Phaser.GameObjects.Image) v.main.setFlipX(flip).setScale(0.6);
    } else if (v.look === 'binary' && v.main) {
      // Fades out over the last 40% of its range, with a matrix flicker.
      const t = p.range > 0 ? p.traveled / p.range : 0;
      const alpha = t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4);
      v.main.setPosition(p.x, p.y).setAlpha(alpha * (tick % 4 < 2 ? 1 : 0.8));
      if (v.main instanceof Phaser.GameObjects.Image) v.main.setFlipX(flip).setScale(0.75);
    } else if (v.look === 'c4' && v.main) {
      // Lob from the hand to the target in ~22 ticks, then sit and blink until it blows.
      const flight = Math.min(22, p.delay);
      const t = Math.min(1, p.age / flight);
      const groundY = p.y + p.h / 2 - 8;
      const x = Phaser.Math.Linear(p.originX, p.x, t);
      const y = Phaser.Math.Linear(p.originY, groundY, t) - Math.sin(t * Math.PI) * 90;
      v.main.setPosition(x, y).setRotation(t < 1 ? t * 6 : 0);
      if (v.main instanceof Phaser.GameObjects.Image) v.main.setScale(0.5);
      const blink = t >= 1 && Math.floor(p.age / (p.age > p.delay - 15 ? 3 : 7)) % 2 === 0;
      v.ring?.setAlpha(t >= 1 ? (blink ? 1 : 0.4) : 0.3);
      if (p.age >= p.delay && !v.struck) {
        v.struck = true;
        v.main.setVisible(false);
        this.explode(p.x, p.y);
      }
    } else if (v.look === 'cash') {
      // Telegraph: a shadow that grows; then bills rain down the column.
      const bottom = p.y + p.h / 2;
      const top = p.y - p.h / 2;
      const pre = Math.min(1, p.age / Math.max(1, p.delay));
      v.ring?.setScale(0.4 + pre * 0.6, 1).setAlpha(0.5 + 0.5 * pre);
      if (p.age >= p.delay) {
        const k = p.age - p.delay;
        if (k % 2 === 0 && v.bills && v.bills.length < 14) {
          const bx = p.x + (((p.id * 37 + k * 53) % 100) / 100 - 0.5) * p.w;
          const b = this.scene.textures.exists(fxKey('bill'))
            ? this.scene.add.image(bx, top, fxKey('bill')).setScale(0.45).setDepth(DEPTH)
            : this.scene.add
                .image(bx, top, '__WHITE')
                .setDisplaySize(16, 8)
                .setTint(0x39ff88)
                .setDepth(DEPTH);
          v.bills.push(b);
        }
        for (const [i, b] of (v.bills ?? []).entries()) {
          b.y = Math.min(bottom - 6, b.y + 14);
          b.rotation = Math.sin((p.age + i * 5) / 3) * 0.6;
        }
      }
    } else if (v.main) v.main.setPosition(p.x, p.y);
  }

  private explode(x: number, y: number): void {
    const key = fxKey('explosion');
    const boom = this.scene.textures.exists(key)
      ? this.scene.add
          .image(x, y, key)
          .setDepth(DEPTH + 2)
          .setScale(0.6)
      : this.scene.add.circle(x, y, 40, 0xffa500).setDepth(DEPTH + 2);
    this.scene.tweens.add({
      targets: boom,
      scale: (boom.scale ?? 1) * 2.1,
      alpha: 0,
      duration: 380,
      ease: 'Cubic.easeOut',
      onComplete: () => boom.destroy(),
    });
    this.scene.cameras.main.shake(180, 0.012);
  }

  /** IAMTHEMUSIC: draw the sound forcefield over the move's active hitbox. */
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
      const key = fxKey('wave');
      w = this.scene.textures.exists(key)
        ? this.scene.add.image(0, 0, key).setDepth(DEPTH + 1)
        : this.scene.add.ellipse(0, 0, 60, 90, 0x8a5cff, 0.4).setDepth(DEPTH + 1);
      this.waves[i] = w;
    }
    const hb = move.hitbox;
    const cx = f.x + f.facing * (hb.x + hb.w / 2);
    const cy = f.y + hb.y + hb.h / 2;
    const t = (f.stateFrame - move.startup) / move.active;
    w.setVisible(true)
      .setPosition(cx + f.facing * t * 14, cy)
      .setAlpha(1 - t * 0.6);
    if (w instanceof Phaser.GameObjects.Image)
      w.setFlipX(f.facing === -1).setScale(0.95 + t * 0.35);
  }

  /** Clear everything (rematch / round reset). */
  reset(): void {
    for (const v of this.views.values()) this.destroy(v);
    this.views.clear();
  }
}
