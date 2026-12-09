import Phaser from 'phaser';
import type { StageDef } from '@three-lives/engine';
import { nextRandom } from '@three-lives/engine';

/**
 * "THE ODYSSEY": the neutral arena, drawn entirely in code (no image files).
 *
 * A synthwave night where the horizon holds all three lives:
 *   left   = suburban houses (The Standard Plan)
 *   middle = aurora + a frozen tour stage (The Side Quest)
 *   right  = SF skyline + a suspension bridge (The Career Pioneer)
 *
 * Static layers are drawn once into textures (cheap to render every frame);
 * only the aurora, floor grid, and a few sparkles animate. Purely visual:
 * the platforms are drawn from the same StageDef the engine collides with.
 */

const W = 960;

// Layers, back to front.
const DEPTH = {
  sky: -100,
  aurora: -95,
  stars: -90,
  sun: -85,
  far: -80,
  near: -75,
  floor: -70,
  platforms: -60,
};
export const OVERLAY_DEPTH = 90;

/** Small seeded RNG so the skyline looks the same every visit. */
function makeRng(seed: number) {
  let st = seed;
  return () => {
    const r = nextRandom(st);
    st = r.rngState;
    return r.value;
  };
}

function lerpColor(a: number, b: number, t: number): number {
  const ca = Phaser.Display.Color.IntegerToColor(a);
  const cb = Phaser.Display.Color.IntegerToColor(b);
  const c = Phaser.Display.Color.Interpolate.ColorWithColor(ca, cb, 100, Math.round(t * 100));
  return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
}

export class StageBackdrop {
  private aurora: Phaser.GameObjects.Graphics;
  private floor: Phaser.GameObjects.Graphics;
  private platformGlow: Phaser.GameObjects.Graphics;
  private shootingTimer = 2500;

  constructor(
    private scene: Phaser.Scene,
    private stage: StageDef,
  ) {
    const H = stage.groundY;
    this.bakeCanvas('odyssey-sky', DEPTH.sky, (ctx) => this.drawSky(ctx, H));
    this.aurora = scene.add.graphics().setDepth(DEPTH.aurora).setBlendMode(Phaser.BlendModes.ADD);
    this.addStars(H);
    this.bake('odyssey-sun', DEPTH.sun, (g) => this.drawSun(g, H));
    this.bake('odyssey-far', DEPTH.far, (g) => this.drawFar(g, H));
    this.bake('odyssey-near', DEPTH.near, (g) => this.drawNear(g, H));
    this.addBlinkingLights(H);
    this.floor = scene.add.graphics().setDepth(DEPTH.floor);
    this.platformGlow = scene.add.graphics().setDepth(DEPTH.platforms);
    this.drawPlatforms();
    this.addOverlays();
  }

  /** Draw once into a texture, reuse it on later visits. */
  private bake(key: string, depth: number, draw: (g: Phaser.GameObjects.Graphics) => void): void {
    if (!this.scene.textures.exists(key)) {
      const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
      draw(g);
      g.generateTexture(key, W, this.stage.height);
      g.destroy();
    }
    this.scene.add.image(0, 0, key).setOrigin(0).setDepth(depth);
  }

  /** Like bake(), but with the browser's 2D canvas (needed for real gradients). */
  private bakeCanvas(
    key: string,
    depth: number,
    draw: (ctx: CanvasRenderingContext2D) => void,
  ): void {
    if (!this.scene.textures.exists(key)) {
      const tex = this.scene.textures.createCanvas(key, W, this.stage.height);
      if (!tex) return;
      draw(tex.getContext());
      tex.refresh();
    }
    this.scene.add.image(0, 0, key).setOrigin(0).setDepth(depth);
  }

  // ---------- static layers ----------

  private drawSky(ctx: CanvasRenderingContext2D, H: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#05030f');
    sky.addColorStop(0.5, '#1d0b3d');
    sky.addColorStop(0.82, '#6a1a5e');
    sky.addColorStop(1, '#ff4f7b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // Soft nebula clouds
    const rand = makeRng(77);
    const blobs = ['59,29,143', '29,95,143', '143,29,106'];
    for (let i = 0; i < 7; i++) {
      const x = rand() * W;
      const y = rand() * H * 0.5;
      const r = 90 + rand() * 90;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${blobs[i % blobs.length]},0.35)`);
      g.addColorStop(1, `rgba(${blobs[i % blobs.length]},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  private drawSun(g: Phaser.GameObjects.Graphics, H: number): void {
    const cx = W / 2;
    const cy = H - 70;
    const R = 115;
    // Glow
    for (let r = R + 60; r > R; r -= 6) {
      g.fillStyle(0xff4f7b, 0.035);
      g.fillCircle(cx, cy, r);
    }
    // Striped retro sun: horizontal bands, gaps grow toward the bottom.
    for (let y = -R; y <= R; y++) {
      const t = (y + R) / (2 * R);
      if (y > -10) {
        const band = (y + 10) % 18;
        const gap = 1 + Math.floor(((y + 10) / (R + 10)) * 9);
        if (band < gap) continue;
      }
      const half = Math.sqrt(R * R - y * y);
      g.fillStyle(lerpColor(0xffe066, 0xff2e88, t), 1);
      g.fillRect(cx - half, cy + y, half * 2, 1);
    }
  }

  private drawFar(g: Phaser.GameObjects.Graphics, H: number): void {
    // Distant mountains with a neon rim
    const rand = makeRng(5);
    const pts: Phaser.Types.Math.Vector2Like[] = [{ x: 0, y: H }];
    for (let x = 0; x <= W; x += 40) pts.push({ x, y: H - 90 - rand() * 70 });
    pts.push({ x: W, y: H });
    g.fillStyle(0x2a1050, 1);
    g.fillPoints(pts, true);
    g.lineStyle(2, 0xff4fd8, 0.5);
    g.strokePoints(pts.slice(1, -1));
  }

  private drawNear(g: Phaser.GameObjects.Graphics, H: number): void {
    const rand = makeRng(42);
    const dark = 0x120626;
    const lit = [0xffd23f, 0xffb347, 0x7ff9ff];
    const windowRow = (x: number, y: number, w: number, h: number, chance: number) => {
      for (let wy = y + 6; wy < y + h - 6; wy += 9) {
        for (let wx = x + 4; wx < x + w - 5; wx += 7) {
          if (rand() < chance) {
            g.fillStyle(lit[Math.floor(rand() * lit.length)], 0.85);
            g.fillRect(wx, wy, 3, 4);
          }
        }
      }
    };

    // LEFT: The Standard Plan: houses, a fence, a hoop.
    const houses = [
      { x: 18, w: 70, h: 46 },
      { x: 104, w: 84, h: 54 },
      { x: 204, w: 66, h: 44 },
    ];
    for (const hs of houses) {
      const top = H - hs.h;
      g.fillStyle(dark, 1);
      g.fillRect(hs.x, top, hs.w, hs.h);
      g.fillTriangle(hs.x - 8, top, hs.x + hs.w / 2, top - 30, hs.x + hs.w + 8, top);
      g.fillStyle(0xffd23f, 0.9);
      g.fillRect(hs.x + 10, top + 12, 12, 10);
      g.fillRect(hs.x + hs.w - 22, top + 12, 12, 10);
      g.fillStyle(0xd7263d, 0.9);
      g.fillRect(hs.x + hs.w / 2 - 6, H - 20, 12, 20); // red door
    }
    g.fillStyle(dark, 1);
    for (let x = 0; x < 300; x += 8) g.fillRect(x, H - 14, 3, 14); // picket fence
    g.fillRect(0, H - 10, 300, 3);
    g.fillRect(288, H - 70, 4, 70); // hoop pole
    g.fillRect(278, H - 78, 22, 14);
    g.lineStyle(2, 0xff7a3d, 1);
    g.strokeCircle(274, H - 62, 7);

    // MIDDLE: The Side Quest: icy ridge + a tiny concert stage with lights.
    g.fillStyle(0x1c2b4a, 1);
    g.fillTriangle(330, H, 420, H - 50, 470, H);
    g.fillTriangle(450, H, 540, H - 62, 640, H);
    g.fillStyle(0xdff6ff, 0.8);
    g.fillTriangle(408, H - 40, 420, H - 50, 432, H - 40);
    g.fillTriangle(526, H - 50, 540, H - 62, 554, H - 50);
    g.fillStyle(dark, 1);
    g.fillRect(420, H - 24, 120, 24); // stage
    g.fillRect(424, H - 64, 4, 40);
    g.fillRect(532, H - 64, 4, 40);
    g.fillRect(424, H - 66, 112, 5); // truss
    for (let i = 0; i < 5; i++) {
      g.fillStyle([0xff2e88, 0x2ec4d6, 0xffd23f][i % 3], 0.18);
      g.fillTriangle(436 + i * 22, H - 61, 420 + i * 22, H - 24, 452 + i * 22, H - 24);
    }
    g.fillStyle(0x2ec4d6, 1);
    g.fillRect(470, H - 34, 20, 8); // DJ booth glow

    // RIGHT: The Career Pioneer: skyline, pyramid tower, suspension bridge.
    let x = 660;
    while (x < W) {
      const bw = 26 + Math.floor(rand() * 30);
      const bh = 50 + Math.floor(rand() * 110);
      g.fillStyle(dark, 1);
      g.fillRect(x, H - bh, bw, bh);
      windowRow(x, H - bh, bw, bh, 0.35);
      x += bw + 2;
    }
    g.fillStyle(dark, 1);
    g.fillTriangle(760, H - 190, 744, H - 40, 776, H - 40); // pyramid tower
    g.fillRect(744, H - 40, 32, 40);
    g.fillStyle(0xff2e2e, 1);
    g.fillCircle(760, H - 192, 2); // aircraft light
    // Bridge
    const deckY = H - 30;
    g.fillStyle(0x0d0420, 1);
    g.fillRect(600, deckY, 140, 4);
    g.fillRect(620, deckY - 60, 5, 64);
    g.fillRect(700, deckY - 60, 5, 64);
    g.lineStyle(1.5, 0x9db4ff, 0.75);
    const cable = new Phaser.Curves.QuadraticBezier(
      new Phaser.Math.Vector2(622, deckY - 60),
      new Phaser.Math.Vector2(662, deckY - 4),
      new Phaser.Math.Vector2(702, deckY - 60),
    );
    cable.draw(g, 24);
    g.lineBetween(600, deckY - 10, 622, deckY - 60);
    g.lineBetween(702, deckY - 60, 740, deckY - 12);
  }

  // ---------- animated bits ----------

  private addStars(H: number): void {
    const rand = makeRng(1234);
    // Three twinkling layers, each a baked texture whose alpha breathes.
    for (let layer = 0; layer < 3; layer++) {
      const key = `odyssey-stars-${layer}`;
      if (!this.scene.textures.exists(key)) {
        const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
        for (let i = 0; i < 70; i++) {
          const size = layer === 2 && rand() < 0.3 ? 2 : 1;
          g.fillStyle(rand() < 0.15 ? 0xffe9a8 : rand() < 0.2 ? 0xa8e9ff : 0xffffff, 1);
          g.fillRect(Math.floor(rand() * W), Math.floor(rand() * H * 0.72), size, size);
        }
        g.generateTexture(key, W, this.stage.height);
        g.destroy();
      }
      const img = this.scene.add.image(0, 0, key).setOrigin(0).setDepth(DEPTH.stars);
      this.scene.tweens.add({
        targets: img,
        alpha: { from: 1, to: 0.25 },
        duration: 1200 + layer * 700,
        yoyo: true,
        repeat: -1,
        delay: layer * 400,
        ease: 'Sine.easeInOut',
      });
    }
    // A few big four-point sparkles.
    for (let i = 0; i < 9; i++) {
      const s = this.scene.add
        .star(rand() * W, 20 + rand() * H * 0.45, 4, 1, 6, 0xffffff)
        .setDepth(DEPTH.stars)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.scene.tweens.add({
        targets: s,
        scale: { from: 0.4, to: 1.2 },
        alpha: { from: 0.3, to: 1 },
        angle: 45,
        duration: 900 + rand() * 1400,
        yoyo: true,
        repeat: -1,
        delay: rand() * 2000,
      });
    }
  }

  private addBlinkingLights(H: number): void {
    const rand = makeRng(9);
    for (let i = 0; i < 10; i++) {
      const light = this.scene.add
        .rectangle(670 + rand() * 280, H - 20 - rand() * 120, 3, 4, 0xffd23f)
        .setDepth(DEPTH.near + 1);
      this.scene.tweens.add({
        targets: light,
        alpha: 0,
        duration: 300 + rand() * 800,
        yoyo: true,
        repeat: -1,
        hold: 1000 + rand() * 4000,
        repeatDelay: rand() * 3000,
      });
    }
  }

  private drawPlatforms(): void {
    const g = this.platformGlow;
    for (const p of this.stage.platforms) {
      // Underside fade so they read as solid-from-above slabs
      g.fillGradientStyle(0x7a3cff, 0x7a3cff, 0x7a3cff, 0x7a3cff, 0.35, 0.35, 0, 0);
      g.fillRect(p.x, p.y, p.w, 22);
      // Neon glow edge
      for (let i = 4; i >= 1; i--) {
        g.fillStyle(0xff4fd8, 0.08 * (5 - i));
        g.fillRect(p.x - i * 2, p.y - i * 2, p.w + i * 4, 4 + i * 4);
      }
      g.fillStyle(0xffe9ff, 1);
      g.fillRect(p.x, p.y, p.w, 3);
    }
    this.scene.tweens.add({
      targets: g,
      alpha: { from: 1, to: 0.8 },
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private addOverlays(): void {
    const { scene } = this;
    if (!scene.textures.exists('fx-scanlines')) {
      const g = scene.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0x000000, 1);
      g.fillRect(0, 0, 4, 1);
      g.generateTexture('fx-scanlines', 4, 3);
      g.destroy();
    }
    scene.add
      .tileSprite(0, 0, W, this.stage.height, 'fx-scanlines')
      .setOrigin(0)
      .setAlpha(0.12)
      .setDepth(OVERLAY_DEPTH);

    if (!scene.textures.exists('fx-vignette')) {
      const tex = scene.textures.createCanvas('fx-vignette', W, this.stage.height);
      const ctx = tex?.getContext();
      if (tex && ctx) {
        const grad = ctx.createRadialGradient(W / 2, 270, 200, W / 2, 270, 620);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(0,0,0,0.65)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, this.stage.height);
        tex.refresh();
      }
    }
    if (scene.textures.exists('fx-vignette')) {
      scene.add.image(0, 0, 'fx-vignette').setOrigin(0).setDepth(OVERLAY_DEPTH);
    }
  }

  /** Call every frame with scene time (ms). */
  update(time: number, delta: number): void {
    const t = time / 1000;
    const H = this.stage.groundY;

    // Aurora: shimmering green/teal curtains across the upper sky.
    const a = this.aurora.clear();
    for (let x = 0; x < W; x += 6) {
      const wave = Math.sin(x * 0.012 + t * 0.6) * 0.5 + Math.sin(x * 0.031 - t * 0.9) * 0.5;
      const top = 40 + wave * 25 + Math.sin(x * 0.004 + t * 0.2) * 30;
      const len = 70 + (wave + 1) * 45;
      const strength = 0.05 + 0.05 * (Math.sin(x * 0.02 + t) + 1);
      a.fillStyle(0x3dffb0, strength);
      a.fillRect(x, top, 6, len);
      a.fillStyle(0x6f7bff, strength * 0.6);
      a.fillRect(x, top - 18, 6, 22);
    }

    // Neon perspective grid on the floor, scrolling toward the viewer.
    const f = this.floor.clear();
    const bottom = this.stage.height;
    const depthPx = bottom - H;
    f.fillGradientStyle(0x1a0630, 0x1a0630, 0x05020c, 0x05020c, 1);
    f.fillRect(0, H, W, depthPx);
    f.lineStyle(1, 0xff2e88, 0.55);
    const vx = W / 2;
    for (let i = -16; i <= 16; i++) {
      f.lineBetween(vx + i * 40, H, vx + i * 150, bottom);
    }
    const scroll = (t * 0.6) % 1;
    for (let i = 0; i < 7; i++) {
      const p = (i + scroll) / 7;
      const y = H + depthPx * p * p;
      f.lineStyle(1, 0xff2e88, 0.25 + 0.5 * p);
      f.lineBetween(0, y, W, y);
    }
    f.fillStyle(0xff9fdc, 1);
    f.fillRect(0, H, W, 2); // horizon line where fighters stand

    // Occasional shooting star.
    this.shootingTimer -= delta;
    if (this.shootingTimer <= 0) {
      this.shootingTimer = 3000 + Math.random() * 5000;
      this.shootingStar();
    }
  }

  private shootingStar(): void {
    const x = 100 + Math.random() * 700;
    const y = 20 + Math.random() * 120;
    const streak = this.scene.add
      .rectangle(x, y, 70, 2, 0xffffff)
      .setOrigin(1, 0.5)
      .setAngle(18)
      .setDepth(DEPTH.stars + 1)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: streak,
      x: x + 260,
      y: y + 85,
      alpha: 0,
      scaleX: 0.3,
      duration: 700,
      ease: 'Quad.easeIn',
      onComplete: () => streak.destroy(),
    });
  }
}
