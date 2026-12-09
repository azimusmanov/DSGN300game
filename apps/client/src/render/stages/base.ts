import Phaser from 'phaser';
import type { PlatformDef, StageDef } from '@three-lives/engine';
import { nextRandom } from '@three-lives/engine';

/**
 * Shared machinery for stage backdrops.
 *
 * Every backdrop is drawn in code, and is purely visual: platforms are drawn from
 * the same StageDef the engine collides with, so what you see is what you stand on.
 * If a PNG exists at assets/stages/<id>.png, it replaces the code-drawn scenery
 * (platforms are still drawn on top so collision stays visible).
 *
 * Backdrops track every object they create so the stage-select screen can swap
 * them live with destroy().
 */

export const W = 960;
export const H = 540;

/** Layers, back to front. Fighters are at 9–13, effects 15–30, HUD 50+. */
export const DEPTH = {
  sky: -100,
  far: -90,
  mid: -80,
  near: -70,
  floor: -65,
  platforms: -60,
  front: -55,
};
export const OVERLAY_DEPTH = 90;

export const stageImageKey = (id: string) => `stage:${id}`;

/** Small seeded RNG so scenery looks the same every visit. */
export function makeRng(seed: number): () => number {
  let st = seed;
  return () => {
    const r = nextRandom(st);
    st = r.rngState;
    return r.value;
  };
}

export function lerpColor(a: number, b: number, t: number): number {
  const ca = Phaser.Display.Color.IntegerToColor(a);
  const cb = Phaser.Display.Color.IntegerToColor(b);
  const c = Phaser.Display.Color.Interpolate.ColorWithColor(ca, cb, 100, Math.round(t * 100));
  return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
}

export abstract class Backdrop {
  private objects: Phaser.GameObjects.GameObject[] = [];
  /** True when a dropped-in PNG replaces the code-drawn scenery. */
  protected usingImage: boolean;

  constructor(
    protected scene: Phaser.Scene,
    protected stage: StageDef,
  ) {
    this.usingImage = scene.textures.exists(stageImageKey(stage.id));
  }

  /** Use the code-drawn scenery even if a PNG exists (menus keep the calmer look). */
  preferDrawn(): this {
    this.usingImage = false;
    return this;
  }

  /**
   * Draw everything. Called right after construction (not from the constructor:
   * subclass fields aren't initialized until the base constructor returns).
   */
  build(): this {
    if (this.usingImage) {
      const img = this.scene.add.image(0, 0, stageImageKey(this.stage.id)).setOrigin(0);
      this.track(img.setDisplaySize(W, H).setDepth(DEPTH.sky));
      this.decorateImage();
    } else {
      this.drawScenery();
    }
    for (const p of this.stage.platforms) this.drawPlatform(p);
    return this;
  }

  /** Draw the stage's background, scenery, and floor. */
  protected abstract drawScenery(): void;

  /** Draw one one-way platform (each stage has its own look). */
  protected abstract drawPlatform(p: PlatformDef): void;

  /** Per-frame animation. Only called when the code-drawn scenery is active. */
  protected animate(_time: number, _delta: number): void {}

  /** Live touches drawn over a painted PNG backdrop (light beams, flicker). Optional. */
  protected decorateImage(): void {}

  update(time: number, delta: number): void {
    if (!this.usingImage) this.animate(time, delta);
  }

  destroy(): void {
    for (const o of this.objects) {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    }
    this.objects = [];
  }

  protected track<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.objects.push(o);
    return o;
  }

  protected graphics(depth: number): Phaser.GameObjects.Graphics {
    return this.track(this.scene.add.graphics().setDepth(depth));
  }

  /** Draw once into a texture (cached across visits) and show it. */
  protected bake(key: string, depth: number, draw: (g: Phaser.GameObjects.Graphics) => void): void {
    if (!this.scene.textures.exists(key)) {
      const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
      draw(g);
      g.generateTexture(key, W, H);
      g.destroy();
    }
    this.track(this.scene.add.image(0, 0, key).setOrigin(0).setDepth(depth));
  }

  /** Like bake(), but with the browser's 2D canvas (needed for real gradients). */
  protected bakeCanvas(
    key: string,
    depth: number,
    draw: (ctx: CanvasRenderingContext2D) => void,
  ): void {
    if (!this.scene.textures.exists(key)) {
      const tex = this.scene.textures.createCanvas(key, W, H);
      if (!tex) return;
      draw(tex.getContext());
      tex.refresh();
    }
    this.track(this.scene.add.image(0, 0, key).setOrigin(0).setDepth(depth));
  }
}

/** CRT scanlines + vignette over everything (add once per scene). */
export function addScreenOverlays(scene: Phaser.Scene, strength = 1): void {
  if (!scene.textures.exists('fx-scanlines')) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x000000, 1);
    g.fillRect(0, 0, 4, 1);
    g.generateTexture('fx-scanlines', 4, 3);
    g.destroy();
  }
  scene.add
    .tileSprite(0, 0, W, H, 'fx-scanlines')
    .setOrigin(0)
    .setAlpha(0.08 * strength)
    .setDepth(OVERLAY_DEPTH);

  if (!scene.textures.exists('fx-vignette')) {
    const tex = scene.textures.createCanvas('fx-vignette', W, H);
    const ctx = tex?.getContext();
    if (tex && ctx) {
      const grad = ctx.createRadialGradient(W / 2, 270, 220, W / 2, 270, 620);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      tex.refresh();
    }
  }
  if (scene.textures.exists('fx-vignette')) {
    scene.add.image(0, 0, 'fx-vignette').setOrigin(0).setAlpha(strength).setDepth(OVERLAY_DEPTH);
  }
}
