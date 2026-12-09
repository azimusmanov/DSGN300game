import Phaser from 'phaser';
import type { PlatformDef, StageDef } from '@three-lives/engine';
import { DEPTH, H, makeRng, W } from './base';
import { ImageBackdrop } from './image';

/** Chunky pixel size for the glow layers (drawn small, scaled up with nearest-neighbour). */
const PX = 6;

/**
 * Eternal Atake (Lil Uzi Vert): the painted moon/space PNG plus live colour and glow like
 * the album cover: a pink/orange nebula wash, a green-blue glow on Earth's rim, purple and
 * teal accents, pulsing bloom on Earth and the UFO, twinkling stars, drifting stardust,
 * and neon-edged rock platforms. Everything is a handful of static images animated by
 * tweens (no per-frame drawing), so it stays at 60 fps.
 */
export class EternalAtakeBackdrop extends ImageBackdrop {
  constructor(scene: Phaser.Scene, stage: StageDef) {
    super(
      scene,
      stage,
      { sky: 0x120a3a, floor: 0x8a8a96 },
      { top: 0xc8c8d8, body: 0x6c6c7c, shadow: 0x44444f },
    );
  }

  /** A low-res canvas texture shown scaled up, so glows read as chunky pixels. */
  private chunky(key: string, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
    const w = Math.ceil(W / PX);
    const h = Math.ceil(H / PX);
    if (!this.scene.textures.exists(key)) {
      const tex = this.scene.textures.createCanvas(key, w, h);
      if (!tex) return undefined;
      draw(tex.getContext(), w, h);
      tex.refresh();
      tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    return this.track(this.scene.add.image(0, 0, key).setOrigin(0).setScale(PX));
  }

  private blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgba: string) {
    const g = ctx.createRadialGradient(x / PX, y / PX, 0, x / PX, y / PX, r / PX);
    g.addColorStop(0, rgba);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  protected decorateImage(): void {
    const s = this.scene;
    const ADD = Phaser.BlendModes.ADD;

    // Colour wash: pinks, oranges, greens, purples, teals over the painting.
    const wash = this.chunky('ea-wash', (ctx) => {
      this.blob(ctx, 330, 170, 260, 'rgba(255,60,170,0.55)'); // hot pink nebula core
      this.blob(ctx, 240, 330, 200, 'rgba(255,120,40,0.45)'); // orange lower nebula
      this.blob(ctx, 470, 60, 170, 'rgba(255,90,200,0.35)'); // pink plume up top
      this.blob(ctx, 110, 420, 200, 'rgba(150,60,255,0.45)'); // purple bottom-left
      this.blob(ctx, 40, 250, 150, 'rgba(0,220,200,0.40)'); // teal edge
      this.blob(ctx, 880, 60, 220, 'rgba(140,70,255,0.40)'); // purple top-right
      this.blob(ctx, 700, 250, 160, 'rgba(0,200,255,0.25)'); // teal under the UFO
      this.blob(ctx, 640, 470, 260, 'rgba(40,255,150,0.30)'); // green Earth body
    });
    wash?.setDepth(DEPTH.far).setBlendMode(ADD).setAlpha(0.8);
    if (wash)
      s.tweens.add({
        targets: wash,
        alpha: 1,
        duration: 3200,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });

    // Earth rim bloom (green-blue) and the bright sunrise flare on its left edge.
    const earth = this.chunky('ea-earth', (ctx) => {
      // Green-blue glow hugging the planet's rim, left (sunrise) to right.
      for (const [x, y, r] of [
        [560, 320, 70],
        [640, 285, 70],
        [730, 275, 70],
        [820, 295, 70],
        [900, 340, 60],
      ])
        this.blob(ctx, x, y, r, 'rgba(60,255,200,0.45)');
      this.blob(ctx, 700, 420, 200, 'rgba(40,160,255,0.30)');
      this.blob(ctx, 500, 360, 120, 'rgba(255,230,200,0.7)');
      this.blob(ctx, 560, 300, 80, 'rgba(255,180,230,0.6)');
    });
    earth
      ?.setDepth(DEPTH.far + 1)
      .setBlendMode(ADD)
      .setAlpha(0.7);
    if (earth)
      s.tweens.add({
        targets: earth,
        alpha: 1,
        duration: 1800,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });

    // UFO: a pulsing teal glow and a shimmering beam.
    const ufo = this.chunky('ea-ufo', (ctx) => {
      this.blob(ctx, 805, 140, 70, 'rgba(120,255,240,0.9)');
      ctx.fillStyle = 'rgba(100,255,230,0.18)';
      ctx.beginPath();
      ctx.moveTo(790 / PX, 150 / PX);
      ctx.lineTo(822 / PX, 150 / PX);
      ctx.lineTo(850 / PX, 290 / PX);
      ctx.lineTo(762 / PX, 290 / PX);
      ctx.fill();
    });
    ufo?.setDepth(DEPTH.far + 1).setBlendMode(ADD);
    if (ufo)
      s.tweens.add({
        targets: ufo,
        alpha: 0.45,
        duration: 700,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });

    // Twinkling stars (chunky pluses in many colours) and drifting stardust.
    const rng = makeRng(77);
    const colors = [0xffffff, 0xff6ad5, 0x7dffcf, 0x8fd3ff, 0xffb347, 0xc39bff];
    for (let i = 0; i < 34; i++) {
      const x = Math.round(rng() * W);
      const y = Math.round(rng() * 330);
      const c = colors[i % colors.length];
      const sz = rng() < 0.3 ? 3 : 2;
      const star = this.track(s.add.container(x, y)).setDepth(DEPTH.mid);
      star.add([s.add.rectangle(0, 0, sz * 3, sz, c), s.add.rectangle(0, 0, sz, sz * 3, c)]);
      star.setBlendMode(ADD).setAlpha(0.2);
      s.tweens.add({
        targets: star,
        alpha: 1,
        duration: 400 + rng() * 900,
        delay: rng() * 2500,
        yoyo: true,
        repeat: -1,
        repeatDelay: rng() * 1500,
        ease: 'Sine.inOut',
      });
    }
    for (let i = 0; i < 36; i++) {
      const x = rng() * W;
      const y = 60 + rng() * 420;
      const c = colors[(i * 7) % colors.length];
      const dust = this.track(s.add.rectangle(x, y, 3, 3, c)).setDepth(DEPTH.near);
      dust.setBlendMode(ADD).setAlpha(0);
      const drift = 18 + rng() * 40;
      s.tweens.add({
        targets: dust,
        y: y - drift * 2,
        x: x + (rng() - 0.5) * drift,
        alpha: { from: 0, to: 0.9 },
        duration: 3000 + rng() * 4000,
        delay: rng() * 4000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });
    }
  }

  /** Floating rock: neon pink top edge with a soft glow, teal underside rim. */
  protected drawPlatform(p: PlatformDef): void {
    const glow = this.graphics(DEPTH.platforms - 1).setBlendMode(Phaser.BlendModes.ADD);
    glow.fillStyle(0xff4fd8, 0.18).fillRect(p.x - 12, p.y - 8, p.w + 24, 26);
    glow.fillStyle(0xff4fd8, 0.22).fillRect(p.x - 8, p.y - 4, p.w + 16, 18);
    this.scene.tweens.add({
      targets: glow,
      alpha: 0.5,
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
    const g = this.graphics(DEPTH.platforms);
    g.fillStyle(0x000000, 0.3).fillRect(p.x - 2, p.y + 12, p.w + 4, 4);
    g.fillStyle(0x5a4a7c, 1).fillRect(p.x - 4, p.y, p.w + 8, 12);
    g.fillStyle(0x2fe0c8, 1).fillRect(p.x - 4, p.y + 9, p.w + 8, 3);
    g.fillStyle(0xffd6f5, 1).fillRect(p.x - 4, p.y, p.w + 8, 3);
    g.fillStyle(0xff4fd8, 1).fillRect(p.x - 4, p.y + 3, p.w + 8, 2);
  }
}
