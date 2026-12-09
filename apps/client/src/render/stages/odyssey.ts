import Phaser from 'phaser';
import type { PlatformDef } from '@three-lives/engine';
import { Backdrop, DEPTH, H, lerpColor, makeRng, W } from './base';

/**
 * THE ODYSSEY: the neutral arena. A synthwave night whose horizon holds all
 * three lives: suburb (left), the tour stage (middle), the city (right).
 */
export class OdysseyBackdrop extends Backdrop {
  private aurora?: Phaser.GameObjects.Graphics;
  private floor?: Phaser.GameObjects.Graphics;
  private shootingTimer = 2500;

  protected drawScenery(): void {
    const G = this.stage.groundY;
    this.bakeCanvas('odyssey-sky', DEPTH.sky, (ctx) => {
      const sky = ctx.createLinearGradient(0, 0, 0, G);
      sky.addColorStop(0, '#05030f');
      sky.addColorStop(0.5, '#1d0b3d');
      sky.addColorStop(0.82, '#6a1a5e');
      sky.addColorStop(1, '#ff4f7b');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, G);
      const rand = makeRng(77);
      const blobs = ['59,29,143', '29,95,143', '143,29,106'];
      for (let i = 0; i < 6; i++) {
        const x = rand() * W;
        const y = rand() * G * 0.5;
        const r = 90 + rand() * 90;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${blobs[i % blobs.length]},0.28)`);
        g.addColorStop(1, `rgba(${blobs[i % blobs.length]},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
    this.aurora = this.graphics(DEPTH.sky + 2).setBlendMode(Phaser.BlendModes.ADD);
    this.addStars(G);
    this.bake('odyssey-sun', DEPTH.far, (g) => this.drawSun(g, G));
    this.bake('odyssey-mountains', DEPTH.far + 2, (g) => this.drawMountains(g, G));
    this.bake('odyssey-skyline', DEPTH.mid, (g) => this.drawSkyline(g, G));
    this.addBlinkingLights(G);
    this.floor = this.graphics(DEPTH.floor);
  }

  private drawSun(g: Phaser.GameObjects.Graphics, G: number): void {
    const cx = W / 2;
    const cy = G - 70;
    const R = 115;
    for (let r = R + 60; r > R; r -= 6) {
      g.fillStyle(0xff4f7b, 0.035);
      g.fillCircle(cx, cy, r);
    }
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

  private drawMountains(g: Phaser.GameObjects.Graphics, G: number): void {
    const rand = makeRng(5);
    const pts: Phaser.Types.Math.Vector2Like[] = [{ x: 0, y: G }];
    for (let x = 0; x <= W; x += 48) pts.push({ x, y: G - 90 - rand() * 60 });
    pts.push({ x: W, y: G });
    g.fillStyle(0x2a1050, 1);
    g.fillPoints(pts, true);
    g.lineStyle(2, 0xff4fd8, 0.45);
    g.strokePoints(pts.slice(1, -1));
  }

  private drawSkyline(g: Phaser.GameObjects.Graphics, G: number): void {
    const rand = makeRng(42);
    const dark = 0x120626;
    // Left: a quiet suburb.
    for (const hs of [
      { x: 24, w: 74, h: 46 },
      { x: 116, w: 86, h: 54 },
      { x: 222, w: 68, h: 42 },
    ]) {
      const top = G - hs.h;
      g.fillStyle(dark, 1);
      g.fillRect(hs.x, top, hs.w, hs.h);
      g.fillTriangle(hs.x - 8, top, hs.x + hs.w / 2, top - 28, hs.x + hs.w + 8, top);
      g.fillStyle(0xffd23f, 0.85);
      g.fillRect(hs.x + 12, top + 12, 11, 9);
      g.fillRect(hs.x + hs.w - 23, top + 12, 11, 9);
    }
    // Middle: icy ridge + the tour stage.
    g.fillStyle(0x1c2b4a, 1);
    g.fillTriangle(340, G, 425, G - 48, 480, G);
    g.fillTriangle(460, G, 540, G - 58, 630, G);
    g.fillStyle(dark, 1);
    g.fillRect(420, G - 22, 120, 22);
    g.fillRect(424, G - 60, 4, 38);
    g.fillRect(532, G - 60, 4, 38);
    g.fillRect(424, G - 62, 112, 4);
    for (let i = 0; i < 5; i++) {
      g.fillStyle([0xff2e88, 0x2ec4d6, 0xffd23f][i % 3], 0.16);
      g.fillTriangle(436 + i * 22, G - 58, 420 + i * 22, G - 22, 452 + i * 22, G - 22);
    }
    // Right: the city.
    let x = 668;
    while (x < W) {
      const bw = 26 + Math.floor(rand() * 30);
      const bh = 50 + Math.floor(rand() * 110);
      g.fillStyle(dark, 1);
      g.fillRect(x, G - bh, bw, bh);
      for (let wy = G - bh + 6; wy < G - 6; wy += 9) {
        for (let wx = x + 4; wx < x + bw - 5; wx += 7) {
          if (rand() < 0.3) {
            g.fillStyle([0xffd23f, 0xffb347, 0x7ff9ff][Math.floor(rand() * 3)], 0.8);
            g.fillRect(wx, wy, 3, 4);
          }
        }
      }
      x += bw + 2;
    }
    g.fillStyle(dark, 1);
    g.fillTriangle(760, G - 190, 744, G - 40, 776, G - 40);
    g.fillRect(744, G - 40, 32, 40);
  }

  private addStars(G: number): void {
    const rand = makeRng(1234);
    for (let layer = 0; layer < 3; layer++) {
      const key = `odyssey-stars-${layer}`;
      if (!this.scene.textures.exists(key)) {
        const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
        for (let i = 0; i < 60; i++) {
          const size = layer === 2 && rand() < 0.3 ? 2 : 1;
          g.fillStyle(rand() < 0.15 ? 0xffe9a8 : rand() < 0.2 ? 0xa8e9ff : 0xffffff, 1);
          g.fillRect(Math.floor(rand() * W), Math.floor(rand() * G * 0.7), size, size);
        }
        g.generateTexture(key, W, H);
        g.destroy();
      }
      const img = this.track(
        this.scene.add
          .image(0, 0, key)
          .setOrigin(0)
          .setDepth(DEPTH.sky + 1),
      );
      this.scene.tweens.add({
        targets: img,
        alpha: { from: 1, to: 0.3 },
        duration: 1300 + layer * 700,
        yoyo: true,
        repeat: -1,
        delay: layer * 400,
        ease: 'Sine.easeInOut',
      });
    }
    for (let i = 0; i < 7; i++) {
      const s = this.track(
        this.scene.add
          .star(rand() * W, 20 + rand() * G * 0.4, 4, 1, 6, 0xffffff)
          .setDepth(DEPTH.sky + 1)
          .setBlendMode(Phaser.BlendModes.ADD),
      );
      this.scene.tweens.add({
        targets: s,
        scale: { from: 0.4, to: 1.1 },
        alpha: { from: 0.3, to: 1 },
        angle: 45,
        duration: 1000 + rand() * 1400,
        yoyo: true,
        repeat: -1,
        delay: rand() * 2000,
      });
    }
  }

  private addBlinkingLights(G: number): void {
    const rand = makeRng(9);
    for (let i = 0; i < 8; i++) {
      const light = this.track(
        this.scene.add
          .rectangle(678 + rand() * 270, G - 20 - rand() * 110, 3, 4, 0xffd23f)
          .setDepth(DEPTH.mid + 1),
      );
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

  protected drawPlatform(p: PlatformDef): void {
    if (this.usingImage) {
      // The Castle: dark flagstone ledges with white etched edges (Lucy Bedroque linework).
      const g = this.graphics(DEPTH.platforms);
      g.fillStyle(0x140708, 0.95).fillRect(p.x, p.y, p.w, 14);
      g.fillStyle(0x5a0f17, 0.9).fillRect(p.x, p.y + 10, p.w, 4);
      g.lineStyle(1, 0xe8dcd8, 0.85).strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, 13);
      for (let x = p.x + 18; x < p.x + p.w - 6; x += 26) g.lineBetween(x, p.y + 2, x - 4, p.y + 12);
      return;
    }
    const g = this.graphics(DEPTH.platforms);
    g.fillGradientStyle(0x7a3cff, 0x7a3cff, 0x7a3cff, 0x7a3cff, 0.35, 0.35, 0, 0);
    g.fillRect(p.x, p.y, p.w, 22);
    for (let i = 4; i >= 1; i--) {
      g.fillStyle(0xff4fd8, 0.07 * (5 - i));
      g.fillRect(p.x - i * 2, p.y - i * 2, p.w + i * 4, 4 + i * 4);
    }
    g.fillStyle(0xffe9ff, 1);
    g.fillRect(p.x, p.y, p.w, 3);
  }

  protected animate(time: number, delta: number): void {
    const t = time / 1000;
    const G = this.stage.groundY;

    // Aurora: soft curtains, faded toward both screen edges.
    if (this.aurora) {
      const a = this.aurora.clear();
      for (let x = 0; x < W; x += 4) {
        const edge = Math.sin((x / W) * Math.PI); // 0 at edges, 1 in the middle
        const wave = Math.sin(x * 0.011 + t * 0.5) * 0.5 + Math.sin(x * 0.027 - t * 0.7) * 0.5;
        const top = 46 + wave * 22 + Math.sin(x * 0.004 + t * 0.2) * 24;
        const len = 60 + (wave + 1) * 38;
        const strength = (0.025 + 0.035 * (Math.sin(x * 0.02 + t) + 1)) * edge;
        a.fillStyle(0x3dffb0, strength);
        a.fillRect(x, top, 4, len);
        a.fillStyle(0x6f7bff, strength * 0.5);
        a.fillRect(x, top - 14, 4, 16);
      }
    }

    // Neon floor grid scrolling toward the viewer.
    if (this.floor) {
      const f = this.floor.clear();
      const depthPx = H - G;
      f.fillGradientStyle(0x1a0630, 0x1a0630, 0x05020c, 0x05020c, 1);
      f.fillRect(0, G, W, depthPx);
      f.lineStyle(1, 0xff2e88, 0.45);
      for (let i = -16; i <= 16; i++) f.lineBetween(W / 2 + i * 40, G, W / 2 + i * 150, H);
      const scroll = (t * 0.6) % 1;
      for (let i = 0; i < 7; i++) {
        const p = (i + scroll) / 7;
        f.lineStyle(1, 0xff2e88, 0.2 + 0.45 * p);
        f.lineBetween(0, G + depthPx * p * p, W, G + depthPx * p * p);
      }
      f.fillStyle(0xff9fdc, 1);
      f.fillRect(0, G, W, 2);
    }

    this.shootingTimer -= delta;
    if (this.shootingTimer <= 0) {
      this.shootingTimer = 3500 + Math.random() * 5000;
      const x = 100 + Math.random() * 700;
      const y = 20 + Math.random() * 110;
      const streak = this.track(
        this.scene.add
          .rectangle(x, y, 70, 2, 0xffffff)
          .setOrigin(1, 0.5)
          .setAngle(18)
          .setDepth(DEPTH.sky + 3)
          .setBlendMode(Phaser.BlendModes.ADD),
      );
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
}
