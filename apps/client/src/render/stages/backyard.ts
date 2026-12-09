import Phaser from 'phaser';
import type { PlatformDef } from '@three-lives/engine';
import { Backdrop, DEPTH, H, makeRng, W } from './base';

/**
 * THE BEACH HOUSE (The Standard Plan). The real art is public/assets/stages/backyard.png (sunny
 * mansion on the beach); this code-drawn suburban backyard is only the fallback if that PNG is missing.
 * One main house, neighbors on both sides, the beach and ocean behind,
 * a mowed lawn. Clouds drift, the sea shimmers, gulls fly by.
 */
export class BackyardBackdrop extends Backdrop {
  private sea?: Phaser.GameObjects.Graphics;
  private clouds: Phaser.GameObjects.Image[] = [];
  private gullTimer = 1500;

  private readonly horizon = 300;

  protected drawScenery(): void {
    const G = this.stage.groundY;
    const HZ = this.horizon;

    this.bakeCanvas('backyard-sky', DEPTH.sky, (ctx) => {
      const sky = ctx.createLinearGradient(0, 0, 0, HZ);
      sky.addColorStop(0, '#7f9fbd');
      sky.addColorStop(0.6, '#b7c9d6');
      sky.addColorStop(1, '#dfe6e8');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, HZ);
      // Sun hiding behind the overcast
      const sun = ctx.createRadialGradient(700, 90, 10, 700, 90, 160);
      sun.addColorStop(0, 'rgba(255,248,220,0.85)');
      sun.addColorStop(1, 'rgba(255,248,220,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(540, 0, 320, 260);
      // Ocean band + beach
      const sea = ctx.createLinearGradient(0, HZ, 0, HZ + 62);
      sea.addColorStop(0, '#5e8fa8');
      sea.addColorStop(1, '#3f7390');
      ctx.fillStyle = sea;
      ctx.fillRect(0, HZ, W, 62);
      ctx.fillStyle = '#e9dcb3';
      ctx.fillRect(0, HZ + 62, W, 22);
      ctx.fillStyle = '#d8c897';
      ctx.fillRect(0, HZ + 80, W, 4);
    });

    // Drifting clouds (two depths, slow parallax)
    this.makeCloudTexture();
    const rand = makeRng(31);
    for (let i = 0; i < 7; i++) {
      const far = i < 4;
      const c = this.track(
        this.scene.add
          .image(rand() * W, 30 + rand() * (far ? 90 : 150), 'backyard-cloud')
          .setDepth(DEPTH.sky + (far ? 1 : 2))
          .setScale(far ? 0.6 + rand() * 0.3 : 1 + rand() * 0.5)
          .setAlpha(far ? 0.7 : 0.9),
      );
      c.setData('speed', far ? 4 + rand() * 4 : 9 + rand() * 6);
      this.clouds.push(c);
    }

    this.sea = this.graphics(DEPTH.sky + 3);
    this.bake('backyard-neighborhood', DEPTH.mid, (g) => this.drawNeighborhood(g, G));
    this.bake('backyard-lawn', DEPTH.floor, (g) => this.drawLawn(g, G));
  }

  private makeCloudTexture(): void {
    if (this.scene.textures.exists('backyard-cloud')) return;
    const tex = this.scene.textures.createCanvas('backyard-cloud', 220, 90);
    const ctx = tex?.getContext();
    if (!tex || !ctx) return;
    const puff = (x: number, y: number, r: number, shade: string) => {
      const g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r);
      g.addColorStop(0, shade);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    puff(60, 55, 38, 'rgba(236,240,243,0.95)');
    puff(110, 40, 46, 'rgba(246,248,250,0.95)');
    puff(160, 55, 38, 'rgba(230,235,239,0.95)');
    puff(110, 62, 40, 'rgba(214,221,227,0.9)');
    tex.refresh();
  }

  private drawNeighborhood(g: Phaser.GameObjects.Graphics, G: number): void {
    // Far lawn between the beach and the yard
    const top = this.horizon + 84;
    g.fillStyle(0x8db873, 1);
    g.fillRect(0, top, W, G - top);
    g.fillStyle(0x7ea866, 1);
    g.fillRect(0, top + 30, W, G - top - 30);
    const house = (
      x: number,
      w: number,
      h: number,
      wall: number,
      roof: number,
      trim: number,
      big = false,
    ) => {
      const top = G - h;
      g.fillStyle(wall, 1);
      g.fillRect(x, top, w, h);
      g.fillStyle(roof, 1);
      g.fillTriangle(x - 14, top + 2, x + w / 2, top - (big ? 70 : 42), x + w + 14, top + 2);
      // Windows with frames
      const rows = big ? 2 : 1;
      const cols = Math.max(2, Math.floor(w / 70));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const wx = x + 16 + c * ((w - 46) / Math.max(1, cols - 1));
          const wy = top + 16 + r * 58;
          g.fillStyle(trim, 1);
          g.fillRect(wx - 2, wy - 2, 34, 30);
          g.fillStyle(0x9cc3d8, 1);
          g.fillRect(wx, wy, 30, 26);
          g.fillStyle(trim, 1);
          g.fillRect(wx + 14, wy, 2, 26);
        }
      }
    };

    // Neighbors (further back, smaller, muted)
    house(10, 150, 120, 0xb9b3a6, 0x6d5a52, 0xe8e4dc);
    house(800, 150, 126, 0xa9b4b8, 0x5a5f6a, 0xe8e4dc);
    // Main house (the family home)
    const mx = 300;
    const mw = 360;
    const mh = 190;
    house(mx, mw, mh, 0xe7dcc6, 0x8a4e3c, 0xffffff, true);
    g.fillStyle(0x8a4e3c, 1);
    g.fillRect(mx + mw - 80, G - mh - 92, 30, 60); // chimney
    // Back door + steps
    g.fillStyle(0x7a5136, 1);
    g.fillRect(mx + mw / 2 - 22, G - 92, 44, 74);
    g.fillStyle(0xd9b25b, 1);
    g.fillCircle(mx + mw / 2 + 12, G - 56, 3);
    // Hedges + trees
    const rand = makeRng(12);
    for (let x = 0; x < W; x += 26) {
      g.fillStyle(rand() < 0.5 ? 0x4e7d43 : 0x5b8a4c, 1);
      g.fillCircle(x + 13, G - 18, 18);
    }
    for (const tx of [210, 745]) {
      g.fillStyle(0x6b4a32, 1);
      g.fillRect(tx - 7, G - 120, 14, 120);
      g.fillStyle(0x4a7a3e, 1);
      g.fillCircle(tx, G - 140, 46);
      g.fillCircle(tx - 32, G - 116, 32);
      g.fillCircle(tx + 32, G - 116, 32);
      g.fillStyle(0x5c8f4c, 1);
      g.fillCircle(tx - 10, G - 152, 26);
    }
    // White picket fence
    g.fillStyle(0xf4f1ea, 1);
    for (let x = 4; x < W; x += 16) {
      g.fillRect(x, G - 34, 9, 34);
      g.fillTriangle(x, G - 34, x + 4.5, G - 40, x + 9, G - 34);
    }
    g.fillRect(0, G - 26, W, 5);
    g.fillRect(0, G - 12, W, 5);
  }

  private drawLawn(g: Phaser.GameObjects.Graphics, G: number): void {
    // Mowed stripes
    for (let i = 0; i < 12; i++) {
      g.fillStyle(i % 2 ? 0x6fa85a : 0x7bb565, 1);
      g.fillRect(i * 80, G, 80, H - G);
    }
    g.fillStyle(0x5a8f48, 1);
    g.fillRect(0, G, W, 3);
  }

  protected drawPlatform(p: PlatformDef): void {
    const g = this.graphics(DEPTH.platforms);
    const G = this.stage.groundY;
    // Posts down to the lawn
    g.fillStyle(0x6b4a32, 1);
    for (const px of [p.x + 10, p.x + p.w - 18]) g.fillRect(px, p.y + 10, 8, G - p.y - 10);
    // Deck boards
    g.fillStyle(0x9b6b43, 1);
    g.fillRect(p.x - 4, p.y, p.w + 8, 12);
    g.fillStyle(0x84583a, 1);
    for (let x = p.x; x < p.x + p.w; x += 18) g.fillRect(x, p.y + 1, 1, 10);
    g.fillStyle(0xc89a68, 1);
    g.fillRect(p.x - 4, p.y, p.w + 8, 3);
  }

  protected animate(time: number, delta: number): void {
    const dt = delta / 1000;
    for (const c of this.clouds) {
      c.x += (c.getData('speed') as number) * dt;
      if (c.x - c.displayWidth / 2 > W) c.x = -c.displayWidth / 2;
    }
    if (this.sea) {
      const s = this.sea.clear();
      const t = time / 1000;
      for (let i = 0; i < 26; i++) {
        const y = this.horizon + 6 + (i % 6) * 9;
        const x = ((i * 137 + t * (8 + (i % 3) * 4)) % (W + 80)) - 40;
        s.fillStyle(0xdff2fb, 0.35 + 0.25 * Math.sin(t * 2 + i));
        s.fillRect(x, y, 22 + (i % 4) * 8, 2);
      }
    }
    this.gullTimer -= delta;
    if (this.gullTimer <= 0) {
      this.gullTimer = 4000 + Math.random() * 5000;
      this.gull();
    }
  }

  private gull(): void {
    const y = 60 + Math.random() * 120;
    const fromLeft = Math.random() < 0.5;
    const g = this.track(this.scene.add.graphics().setDepth(DEPTH.sky + 4));
    g.lineStyle(2, 0x4a4f57, 1);
    g.beginPath();
    g.moveTo(-8, 0);
    g.lineTo(0, 4);
    g.lineTo(8, 0);
    g.strokePath();
    g.setPosition(fromLeft ? -20 : W + 20, y);
    this.scene.tweens.add({
      targets: g,
      x: fromLeft ? W + 20 : -20,
      y: y - 30 + Math.random() * 60,
      duration: 9000,
      onComplete: () => g.destroy(),
    });
    this.scene.tweens.add({ targets: g, scaleY: 0.4, duration: 260, yoyo: true, repeat: 30 });
  }
}
