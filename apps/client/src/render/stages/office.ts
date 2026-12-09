import Phaser from 'phaser';
import type { PlatformDef } from '@three-lives/engine';
import { Backdrop, DEPTH, H, makeRng, W } from './base';

/**
 * THE OFFICE (The Career Pioneer): a sleek, modern hallway high up in a
 * Manhattan skyscraper. Floor-to-ceiling windows on a calm dusk skyline,
 * glass conference doors, a couch, a bean bag, plants, pendant lights,
 * and a calm rug. No platforms: a flat, clean fight.
 */
export class OfficeBackdrop extends Backdrop {
  private clouds: Phaser.GameObjects.Image[] = [];
  private planeTimer = 2000;

  private readonly ceiling = 64;
  private readonly sill = 400;

  protected drawScenery(): void {
    const G = this.stage.groundY;

    this.bakeCanvas('office-view', DEPTH.sky, (ctx) => {
      const sky = ctx.createLinearGradient(0, this.ceiling, 0, this.sill);
      sky.addColorStop(0, '#5f7fae');
      sky.addColorStop(0.55, '#b9a7c4');
      sky.addColorStop(1, '#f2c49c');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, this.sill);
      // Distant skyline (two depths)
      const rand = makeRng(64);
      const layer = (color: string, minH: number, maxH: number, lit: number) => {
        let x = -10;
        while (x < W) {
          const w = 24 + rand() * 46;
          const h = minH + rand() * (maxH - minH);
          ctx.fillStyle = color;
          ctx.fillRect(x, this.sill - h, w, h);
          for (let wy = this.sill - h + 6; wy < this.sill - 4; wy += 8) {
            for (let wx = x + 4; wx < x + w - 4; wx += 6) {
              if (rand() < lit) {
                ctx.fillStyle = 'rgba(255,224,160,0.75)';
                ctx.fillRect(wx, wy, 2, 3);
              }
            }
          }
          x += w + 3;
        }
      };
      layer('#8a90ad', 60, 150, 0.04);
      layer('#5e6585', 40, 210, 0.12);
      // A famous-ish spire tower silhouette (generic)
      ctx.fillStyle = '#4b5170';
      ctx.fillRect(612, this.sill - 250, 46, 250);
      ctx.fillRect(622, this.sill - 290, 26, 40);
      ctx.fillRect(630, this.sill - 330, 10, 40);
      ctx.fillRect(634, this.sill - 360, 2, 30);
    });

    // Slow clouds across the view
    this.makeCloud();
    const rand = makeRng(19);
    for (let i = 0; i < 4; i++) {
      const c = this.track(
        this.scene.add
          .image(rand() * W, this.ceiling + 30 + rand() * 90, 'office-cloud')
          .setDepth(DEPTH.sky + 1)
          .setAlpha(0.5)
          .setScale(0.8 + rand() * 0.6),
      );
      c.setData('speed', 3 + rand() * 4);
      this.clouds.push(c);
    }
    this.addSkylineBlinks();

    this.bake('office-interior', DEPTH.mid, (g) => this.drawInterior(g, G));
    this.addPendantGlow();
    this.bakeCanvas('office-floor', DEPTH.floor, (ctx) => {
      const fl = ctx.createLinearGradient(0, G, 0, H);
      fl.addColorStop(0, '#cfc7bc');
      fl.addColorStop(1, '#a89f94');
      ctx.fillStyle = fl;
      ctx.fillRect(0, G, W, H - G);
      // Window light reflected on the polished floor
      for (let x = 0; x < W; x += 160) {
        ctx.fillStyle = 'rgba(255,230,200,0.18)';
        ctx.beginPath();
        ctx.moveTo(x + 20, G);
        ctx.lineTo(x + 140, G);
        ctx.lineTo(x + 170, H);
        ctx.lineTo(x + 30, H);
        ctx.fill();
      }
      // Calm rug in perspective
      ctx.fillStyle = '#5e7f7a';
      ctx.beginPath();
      ctx.moveTo(250, G + 10);
      ctx.lineTo(710, G + 10);
      ctx.lineTo(780, H - 10);
      ctx.lineTo(180, H - 10);
      ctx.fill();
      ctx.strokeStyle = '#d9cfb8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(266, G + 18);
      ctx.lineTo(694, G + 18);
      ctx.lineTo(756, H - 18);
      ctx.lineTo(204, H - 18);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#e8e2d8';
      ctx.fillRect(0, G, W, 3);
    });
  }

  private makeCloud(): void {
    if (this.scene.textures.exists('office-cloud')) return;
    const tex = this.scene.textures.createCanvas('office-cloud', 200, 60);
    const ctx = tex?.getContext();
    if (!tex || !ctx) return;
    for (const [x, y, r] of [
      [50, 34, 26],
      [95, 26, 32],
      [145, 34, 26],
    ]) {
      const g = ctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, 'rgba(255,240,235,0.9)');
      g.addColorStop(1, 'rgba(255,240,235,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    tex.refresh();
  }

  private drawInterior(g: Phaser.GameObjects.Graphics, G: number): void {
    // Ceiling with recessed light strips
    g.fillStyle(0xe9e6e1, 1);
    g.fillRect(0, 0, W, this.ceiling);
    g.fillStyle(0xd4d0c9, 1);
    g.fillRect(0, this.ceiling - 6, W, 6);
    for (let x = 60; x < W; x += 180) {
      g.fillStyle(0xfffbea, 1);
      g.fillRect(x, 22, 90, 6);
    }
    // Window mullions + sill
    g.fillStyle(0x2b2f38, 1);
    for (let x = 0; x <= W; x += 120) g.fillRect(x - 3, this.ceiling, 6, this.sill - this.ceiling);
    g.fillRect(0, this.ceiling, W, 4);
    // Lower wall (below the windows)
    g.fillStyle(0xf1eee9, 1);
    g.fillRect(0, this.sill, W, G - this.sill);
    g.fillStyle(0xd8d3cb, 1);
    g.fillRect(0, this.sill, W, 5);
    g.fillRect(0, G - 10, W, 10);

    // Glass conference doors (center-right)
    const dx = 600;
    const dw = 150;
    g.fillStyle(0x2b2f38, 1);
    g.fillRect(dx - 6, this.ceiling + 40, dw + 12, G - this.ceiling - 40);
    g.fillStyle(0xbcd3dd, 0.9);
    g.fillRect(dx, this.ceiling + 46, dw / 2 - 2, G - this.ceiling - 46);
    g.fillRect(dx + dw / 2 + 2, this.ceiling + 46, dw / 2 - 2, G - this.ceiling - 46);
    g.fillStyle(0xffffff, 0.35);
    g.fillRect(dx + 8, this.ceiling + 56, 10, 200); // glass glare
    g.fillRect(dx + dw / 2 + 12, this.ceiling + 56, 6, 160);
    g.fillStyle(0xd9dde2, 1);
    g.fillRect(dx + dw / 2 - 10, 300, 4, 60); // handles
    g.fillRect(dx + dw / 2 + 6, 300, 4, 60);
    g.fillStyle(0xffffff, 0.6);
    g.fillRect(dx + 20, 230, dw - 40, 2); // frosted band
    g.fillRect(dx + 20, 238, dw - 40, 2);

    // Couch (left)
    const cx = 70;
    g.fillStyle(0x3d4a5c, 1);
    g.fillRect(cx, G - 70, 200, 40); // back
    g.fillRect(cx - 12, G - 52, 224, 34); // seat
    g.fillStyle(0x334052, 1);
    g.fillRect(cx - 18, G - 62, 18, 46); // arms
    g.fillRect(cx + 200, G - 62, 18, 46);
    g.fillStyle(0xc9a24a, 1);
    g.fillRect(cx + 30, G - 64, 30, 20); // cushion
    g.fillStyle(0x222222, 1);
    g.fillRect(cx, G - 18, 6, 8);
    g.fillRect(cx + 194, G - 18, 6, 8);

    // Bean bag (right)
    g.fillStyle(0xd97a4a, 1);
    g.fillEllipse(860, G - 26, 92, 54);
    g.fillStyle(0xc0683c, 1);
    g.fillEllipse(866, G - 16, 70, 28);

    // Plants
    for (const px of [330, 790]) {
      g.fillStyle(0xf5f2ec, 1);
      g.fillRect(px - 16, G - 44, 32, 34);
      g.fillStyle(0x3f7a4a, 1);
      g.fillEllipse(px, G - 70, 40, 56);
      g.fillStyle(0x4f8f58, 1);
      g.fillEllipse(px - 14, G - 60, 24, 40);
      g.fillEllipse(px + 14, G - 62, 24, 40);
    }

    // Pendant lamps hanging from the ceiling
    for (const lx of [170, 480]) {
      g.fillStyle(0x2b2f38, 1);
      g.fillRect(lx - 1, this.ceiling, 2, 90);
      g.fillTriangle(
        lx - 26,
        this.ceiling + 112,
        lx,
        this.ceiling + 86,
        lx + 26,
        this.ceiling + 112,
      );
      g.fillStyle(0xfff1c9, 1);
      g.fillRect(lx - 20, this.ceiling + 110, 40, 3);
    }
  }

  private addPendantGlow(): void {
    for (const lx of [170, 480]) {
      const glow = this.track(
        this.scene.add
          .ellipse(lx, this.ceiling + 150, 120, 80, 0xffe7a8, 0.12)
          .setDepth(DEPTH.mid + 1)
          .setBlendMode(Phaser.BlendModes.ADD),
      );
      this.scene.tweens.add({
        targets: glow,
        alpha: 0.2,
        duration: 2400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  private addSkylineBlinks(): void {
    const rand = makeRng(3);
    for (let i = 0; i < 6; i++) {
      const b = this.track(
        this.scene.add
          .rectangle(40 + rand() * 880, this.sill - 120 - rand() * 120, 3, 3, 0xff4040)
          .setDepth(DEPTH.sky + 2),
      );
      this.scene.tweens.add({
        targets: b,
        alpha: 0.1,
        duration: 600,
        yoyo: true,
        repeat: -1,
        delay: rand() * 1500,
        hold: 400,
      });
    }
  }

  protected drawPlatform(_p: PlatformDef): void {
    // The Office has no platforms by design.
  }

  protected animate(_time: number, delta: number): void {
    const dt = delta / 1000;
    for (const c of this.clouds) {
      c.x += (c.getData('speed') as number) * dt;
      if (c.x - c.displayWidth / 2 > W) c.x = -c.displayWidth / 2;
    }
    this.planeTimer -= delta;
    if (this.planeTimer <= 0) {
      this.planeTimer = 9000 + Math.random() * 6000;
      const y = this.ceiling + 40 + Math.random() * 60;
      const plane = this.track(
        this.scene.add.rectangle(-10, y, 3, 2, 0xffffff).setDepth(DEPTH.sky + 2),
      );
      this.scene.tweens.add({
        targets: plane,
        x: W + 10,
        y: y - 20,
        duration: 14000,
        onComplete: () => plane.destroy(),
      });
      this.scene.tweens.add({ targets: plane, alpha: 0.2, duration: 400, yoyo: true, repeat: 34 });
    }
  }

  /** I AM MUSIC is almost all white: a soft floor shadow band keeps the fighters readable. */
  protected decorateImage(): void {
    const g = this.graphics(DEPTH.front);
    g.fillStyle(0x000000, 0.12).fillRect(0, this.stage.groundY - 34, 960, 34);
    g.fillStyle(0x000000, 0.22).fillRect(0, this.stage.groundY - 6, 960, 6);
  }
}
