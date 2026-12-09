import Phaser from 'phaser';
import type { PlatformDef } from '@three-lives/engine';
import { Backdrop, DEPTH, H, makeRng, W } from './base';

/**
 * THE SHOW (The Side Quest): an old ornate ballroom turned concert venue:
 * a "starry sky" ceiling and Spanish-courtyard arches (inspired by the grand
 * Chicago ballrooms), red curtains, a lighting truss with sweeping beams,
 * gentle strobes, and a bobbing crowd. The 4 platforms are two balconies
 * and two speaker stacks.
 */
export class ShowBackdrop extends Backdrop {
  private beams: Phaser.GameObjects.Graphics[] = [];
  private crowd?: Phaser.GameObjects.Graphics;
  private lightPools?: Phaser.GameObjects.Graphics;
  private strobe?: Phaser.GameObjects.Rectangle;
  private strobeTimer = 1500;

  private readonly trussY = 104;
  private readonly stageL = 300;
  private readonly stageR = 660;

  protected drawScenery(): void {
    const G = this.stage.groundY;

    this.bakeCanvas('show-room', DEPTH.sky, (ctx) => {
      // Ceiling: a deep night "sky" with soft cloud haze (the ballroom's famous ceiling)
      const ceil = ctx.createLinearGradient(0, 0, 0, G);
      ceil.addColorStop(0, '#05030c');
      ceil.addColorStop(0.5, '#120a24');
      ceil.addColorStop(1, '#1f0f26');
      ctx.fillStyle = ceil;
      ctx.fillRect(0, 0, W, G);
      const rand = makeRng(88);
      for (let i = 0; i < 5; i++) {
        const x = rand() * W;
        const y = 20 + rand() * 80;
        const r = 80 + rand() * 80;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(90,70,140,0.22)');
        g.addColorStop(1, 'rgba(90,70,140,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < 140; i++) {
        ctx.fillStyle = rand() < 0.2 ? 'rgba(255,220,160,0.9)' : 'rgba(255,255,255,0.7)';
        ctx.fillRect(Math.floor(rand() * W), Math.floor(rand() * 150), rand() < 0.15 ? 2 : 1, 1);
      }
    });

    this.bake('show-architecture', DEPTH.far, (g) => this.drawArchitecture(g, G));

    // Sweeping spotlight beams from the truss
    const colors = [0xff2e88, 0x2ec4d6, 0xffd23f, 0x8a5cff, 0x2ec4d6, 0xff2e88];
    colors.forEach((color, i) => {
      const beam = this.graphics(DEPTH.mid).setBlendMode(Phaser.BlendModes.ADD);
      beam.fillStyle(color, 0.13);
      beam.fillTriangle(0, 0, -55, 430, 55, 430);
      beam.fillStyle(color, 0.12);
      beam.fillTriangle(0, 0, -22, 430, 22, 430);
      beam.setPosition(this.stageL + 20 + i * 64, this.trussY + 6);
      beam.setRotation((i % 2 ? 1 : -1) * 0.35);
      this.scene.tweens.add({
        targets: beam,
        rotation: (i % 2 ? -1 : 1) * 0.45,
        duration: 1600 + i * 230,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.beams.push(beam);
    });

    this.bake('show-truss', DEPTH.mid + 1, (g) => {
      g.fillStyle(0x2a2a33, 1);
      g.fillRect(this.stageL - 30, this.trussY - 6, this.stageR - this.stageL + 60, 12);
      g.lineStyle(1, 0x55556a, 1);
      for (let x = this.stageL - 30; x < this.stageR + 30; x += 12) {
        g.lineBetween(x, this.trussY - 6, x + 12, this.trussY + 6);
      }
      for (let i = 0; i < 6; i++) {
        g.fillStyle(0x111118, 1);
        g.fillRect(this.stageL + 12 + i * 64, this.trussY + 4, 16, 10);
      }
    });

    this.lightPools = this.graphics(DEPTH.floor + 1).setBlendMode(Phaser.BlendModes.ADD);
    this.crowd = this.graphics(DEPTH.near);
    this.bake('show-floor', DEPTH.floor, (g) => {
      g.fillStyle(0x1a1016, 1);
      g.fillRect(0, G, W, H - G);
      g.fillStyle(0x24161e, 1);
      for (let x = 0; x < W; x += 48) g.fillRect(x, G, 1, H - G);
      g.fillStyle(0x6b4a5a, 1);
      g.fillRect(0, G, W, 2);
    });

    this.strobe = this.track(
      this.scene.add
        .rectangle(0, 0, W, H, 0xffffff, 1)
        .setOrigin(0)
        .setAlpha(0)
        .setDepth(DEPTH.front),
    );
  }

  private drawArchitecture(g: Phaser.GameObjects.Graphics, G: number): void {
    const wall = 0x2b1520;
    const wallDark = 0x1d0d16;
    const gold = 0xc9a24a;
    const L = this.stageL;
    const R = this.stageR;

    // Side walls with Spanish-courtyard arches
    g.fillStyle(wall, 1);
    g.fillRect(0, 150, L, G - 150);
    g.fillRect(R, 150, W - R, G - 150);
    const arch = (x: number, y: number, w: number, h: number) => {
      g.fillStyle(wallDark, 1);
      g.fillRect(x, y + w / 2, w, h - w / 2);
      g.fillCircle(x + w / 2, y + w / 2, w / 2);
      g.lineStyle(2, gold, 0.7);
      g.beginPath();
      g.arc(x + w / 2, y + w / 2, w / 2 + 2, Math.PI, 0);
      g.strokePath();
      g.lineBetween(x - 2, y + w / 2, x - 2, y + h);
      g.lineBetween(x + w + 2, y + w / 2, x + w + 2, y + h);
    };
    for (const x of [40, 140, 240 - 10]) arch(x, 300, 50, 120);
    for (const x of [R + 20, R + 120, R + 220]) arch(x, 300, 50, 120);
    // Upper tier of small arches
    for (let x = 20; x < L - 30; x += 46) arch(x, 175, 26, 50);
    for (let x = R + 14; x < W - 30; x += 46) arch(x, 175, 26, 50);
    // Gold cornice lines
    g.fillStyle(gold, 0.8);
    g.fillRect(0, 150, L, 3);
    g.fillRect(R, 150, W - R, 3);
    g.fillRect(0, 290, L, 2);
    g.fillRect(R, 290, W - R, 2);

    // Proscenium + red curtains
    g.fillStyle(0x3a1a22, 1);
    g.fillRect(L - 18, 92, R - L + 36, G - 92);
    for (let x = L; x < R; x += 12) {
      const fold = Math.sin((x - L) / 12) > 0;
      g.fillStyle(fold ? 0x9e1b2e : 0x7a1222, 1);
      g.fillRect(x, 118, 12, G - 140 - 118);
    }
    g.fillStyle(0xb5223a, 1);
    g.fillRect(L - 6, 112, R - L + 12, 22); // valance
    g.fillStyle(gold, 1);
    g.fillRect(L - 6, 132, R - L + 12, 3);
    // Raised stage deck (behind the fighters)
    g.fillStyle(0x0f0a10, 1);
    g.fillRect(L - 10, G - 40, R - L + 20, 40);
    g.fillStyle(0x3a2a30, 1);
    g.fillRect(L - 10, G - 40, R - L + 20, 3);
    // DJ booth glow
    g.fillStyle(0x151018, 1);
    g.fillRect(W / 2 - 50, G - 70, 100, 30);
    g.fillStyle(0x2ec4d6, 1);
    g.fillRect(W / 2 - 40, G - 66, 80, 4);
  }

  /**
   * Over the painted arena: sweeping spotlight beams and pulsing pyro glow at the flame
   * cannons. Tweens only (no per-frame drawing or allocation).
   */
  /**
   * Over the painted Luv Is Rage arena: two soft, slow-drifting light washes (pink and blue)
   * and gentle rain. Calm for the demo: no flashing, tweens only.
   */
  protected decorateImage(): void {
    const sc = this.scene;
    const washes: [number, number, number][] = [
      [0xff3fa4, 260, 0],
      [0x3f6bff, 700, 1],
    ];
    washes.forEach(([color, x, i]) => {
      const w = this.track(
        sc.add
          .ellipse(x, 220, 520, 300, color, 0.1)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(DEPTH.near),
      );
      sc.tweens.add({
        targets: w,
        x: x + (i ? -120 : 120),
        alpha: 0.16,
        duration: 7000 + i * 1500,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    });
    // Rain: a few thin streaks falling slowly (pooled once, looped by tweens).
    for (let k = 0; k < 26; k++) {
      const x = (k * 37) % 960;
      const drop = this.track(
        sc.add.rectangle(x, -20, 1, 18, 0xdfe6ff, 0.22).setDepth(DEPTH.near + 1),
      );
      sc.tweens.add({
        targets: drop,
        y: 470,
        x: x - 40,
        duration: 1600 + (k % 5) * 220,
        delay: (k * 130) % 1600,
        repeat: -1,
      });
    }
  }

  protected drawPlatform(p: PlatformDef): void {
    const g = this.graphics(DEPTH.platforms);
    const G = this.stage.groundY;
    const gold = 0xc9a24a;
    if (this.usingImage) {
      // Luv Is Rage: dark stage-truss risers with a soft pink / blue neon edge.
      const neon = p.x < 480 ? 0xff4fb0 : 0x4f7bff;
      g.fillStyle(0x0d0716, 0.92).fillRect(p.x, p.y, p.w, 12);
      g.fillStyle(neon, 0.9).fillRect(p.x, p.y, p.w, 2);
      g.fillStyle(neon, 0.35).fillRect(p.x, p.y + 10, p.w, 2);
      g.fillStyle(0x0d0716, 0.85);
      for (const px of [p.x + 10, p.x + p.w - 16]) g.fillRect(px, p.y + 12, 6, G - p.y - 12);
      return;
    }
    if (p.y < 300) {
      // Balcony: slab, ornate railing above, arch support below
      g.fillStyle(0x3a1f2c, 1);
      g.fillRect(p.x, p.y, p.w, 18);
      g.fillStyle(gold, 1);
      g.fillRect(p.x, p.y, p.w, 3);
      g.fillRect(p.x, p.y + 15, p.w, 2);
      g.fillStyle(0x24121c, 1);
      for (let x = p.x + 6; x < p.x + p.w - 4; x += 14) {
        g.fillRect(x, p.y - 22, 4, 22); // balusters
      }
      g.fillStyle(gold, 0.9);
      g.fillRect(p.x, p.y - 24, p.w, 3); // handrail
      g.fillStyle(0x24121c, 0.9);
      g.fillTriangle(p.x + 20, p.y + 18, p.x + p.w / 2, p.y + 48, p.x + p.w - 20, p.y + 18);
    } else {
      // Speaker stack down to the floor
      const cabH = (G - p.y) / 2;
      for (let i = 0; i < 2; i++) {
        const y = p.y + i * cabH;
        g.fillStyle(0x121216, 1);
        g.fillRect(p.x, y, p.w, cabH - 2);
        g.lineStyle(2, 0x2c2c36, 1);
        g.strokeRect(p.x + 2, y + 2, p.w - 4, cabH - 6);
        const r = Math.min(cabH, p.w / 2) * 0.32;
        for (const cx of [p.x + p.w * 0.28, p.x + p.w * 0.72]) {
          g.fillStyle(0x2a2a33, 1);
          g.fillCircle(cx, y + cabH / 2, r);
          g.fillStyle(0x0a0a0d, 1);
          g.fillCircle(cx, y + cabH / 2, r * 0.45);
        }
      }
      g.fillStyle(0x6a6a7a, 1);
      g.fillRect(p.x, p.y, p.w, 3);
    }
  }

  protected animate(time: number, delta: number): void {
    const t = time / 1000;
    const G = this.stage.groundY;

    // Colored light pools sliding across the dance floor
    if (this.lightPools) {
      const lp = this.lightPools.clear();
      const cols = [0xff2e88, 0x2ec4d6, 0xffd23f];
      for (let i = 0; i < 3; i++) {
        const x = W / 2 + Math.sin(t * (0.6 + i * 0.25) + i * 2) * 330;
        lp.fillStyle(cols[i], 0.14);
        lp.fillEllipse(x, G + 26, 210, 40);
      }
    }

    // Crowd silhouettes bobbing to the beat (~120 BPM)
    if (this.crowd) {
      const c = this.crowd.clear();
      const beat = Math.abs(Math.sin(t * Math.PI * 2));
      const rand = makeRng(5);
      for (let i = 0; i < 46; i++) {
        const x = i * 21 + rand() * 10;
        if (x > this.stageL - 20 && x < this.stageR + 20) continue; // keep the stage visible
        const bob = beat * (3 + (i % 3) * 2) * (i % 2 ? 1 : 0.6);
        const hy = G - 26 - rand() * 10 - bob;
        c.fillStyle(0x0a0610, 1);
        c.fillCircle(x, hy, 8);
        c.fillRect(x - 10, hy + 6, 20, G - hy);
        if (i % 7 === 0 && beat > 0.6) c.fillRect(x + 6, hy - 22, 4, 18); // hands up
      }
    }

    // Gentle strobe (no rapid flashing)
    this.strobeTimer -= delta;
    if (this.strobeTimer <= 0 && this.strobe) {
      this.strobeTimer = 1300 + Math.random() * 1600;
      this.strobe.setAlpha(0.1);
      this.scene.tweens.add({ targets: this.strobe, alpha: 0, duration: 160 });
    }
  }
}
