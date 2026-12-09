import Phaser from 'phaser';
import type { FighterState } from '@three-lives/engine';
import { bodyRect, getMove, hitboxRect, moveTotalTicks } from '@three-lives/engine';
import { lookFor } from './characterLook';
import type { Effects } from './effects';
import { spriteSetFor, type SpriteSet } from './spriteManifest';
import { addText } from './text';

const SLOT_COLORS = ['#ffd23f', '#ff6b6b'];
/** Outline glow per player so dark outfits stay readable on the night stage. */
const SLOT_GLOW = [0xffd23f, 0xff6b6b];
const SLOT_TAGS = ['YOU', 'CPU'];

/** Which animation to show for each engine state (with fallbacks if a sheet is missing). */
export const FALLBACKS: Record<string, string[]> = {
  walk: ['idle'],
  jump: ['fall', 'idle'],
  fall: ['jump', 'idle'],
  block: ['idle'],
  punch: ['kick', 'idle'],
  punch2: ['punch', 'kick', 'idle'],
  kick: ['punch', 'idle'],
  sweep: ['kick', 'punch', 'idle'],
  special1: ['punch', 'idle'],
  special2: ['kick', 'idle'],
  hit: ['idle'],
  knockdown: ['ko', 'hit', 'idle'],
  getup: ['idle'],
  ko: ['knockdown', 'hit', 'idle'],
  victory: ['idle'],
};

function animForState(f: FighterState): string {
  switch (f.state) {
    case 'attack':
      return f.move ?? 'punch';
    case 'hitstun':
      return 'hit';
    case 'crouch':
      return 'block';
    default:
      return f.state;
  }
}

/**
 * Draws one fighter by READING engine state; it never changes it.
 *
 * Sprite mode: if sprite sheets exist (see data/assets.json), pick the
 * animation from `state` and the frame from `stateFrame`. Because frames come
 * from engine ticks, hit-pause freezes the animation too.
 *
 * Rectangle mode (fallback): a colored box sized to the engine's body, with a
 * "limb" that shows the real hitbox during attacks.
 */
export class FighterSprite {
  private sprites: SpriteSet | null;
  private sprite?: Phaser.GameObjects.Sprite;
  private body: Phaser.GameObjects.Rectangle;
  private limb: Phaser.GameObjects.Rectangle;
  private eye: Phaser.GameObjects.Rectangle;
  private shield: Phaser.GameObjects.Rectangle;
  private label: Phaser.GameObjects.Text;
  private tag: Phaser.GameObjects.Text;
  private shadow: Phaser.GameObjects.Ellipse;
  private flashTicks = 0;
  /** Alternate punch / punch2 strips on consecutive punches (cosmetic only). */
  private punchFlip = false;
  private lastPunchTick = -1;
  private wasGrounded = true;

  constructor(
    scene: Phaser.Scene,
    fighter: FighterState,
    private effects: Effects,
    tagText?: string,
  ) {
    const look = lookFor(fighter.characterId);
    this.sprites = spriteSetFor(scene, fighter.characterId);

    this.shadow = scene.add.ellipse(0, 0, 72, 14, 0x000000, 0.35).setDepth(9);
    this.limb = scene.add.rectangle(0, 0, 10, 10, look.fill).setOrigin(0, 0).setDepth(10);
    this.limb.setStrokeStyle(2, look.stroke);
    this.body = scene.add.rectangle(0, 0, 10, 10, look.fill).setOrigin(0, 0).setDepth(11);
    this.body.setStrokeStyle(3, look.stroke);
    this.eye = scene.add.rectangle(0, 0, 10, 6, look.stroke).setOrigin(0.5).setDepth(12);
    this.shield = scene.add
      .rectangle(0, 0, 6, 10, 0x7ff9ff, 0.5)
      .setOrigin(0.5, 1)
      .setDepth(12)
      .setStrokeStyle(2, 0xdffcff);
    this.label = addText(scene, 0, 0, look.short, {
      fontSize: '11px',
      fontStyle: 'bold',
      color: look.text,
    })
      .setOrigin(0.5)
      .setDepth(12);
    this.tag = addText(scene, 0, 0, tagText ?? SLOT_TAGS[fighter.slot] ?? `P${fighter.slot + 1}`, {
      fontSize: '14px',
      fontStyle: 'bold',
      color: SLOT_COLORS[fighter.slot],
      stroke: '#000000',
      strokeThickness: 4,
    })
      .setOrigin(0.5, 1)
      .setDepth(13);

    if (this.sprites) {
      const idle = this.sprites.anims.get('idle')!;
      this.sprite = scene.add
        .sprite(fighter.x, fighter.y, idle.key, 0)
        .setOrigin(0.5, 1)
        .setScale(this.sprites.scale)
        .setDepth(11);
      for (const o of [this.body, this.limb, this.eye, this.label]) o.setVisible(false);
      try {
        // WebGL-only effect; on the Canvas renderer preFX is null and we just skip it.
        this.sprite.preFX?.setPadding(4);
        this.sprite.preFX?.addGlow(SLOT_GLOW[fighter.slot] ?? 0xffffff, 1.6, 0, false, 0.1, 6);
      } catch {
        /* cosmetic only */
      }
    }
  }

  /** White flash for a few frames when hit. */
  flash(): void {
    this.flashTicks = 6;
  }

  update(f: FighterState, time: number): void {
    const r = bodyRect(f);
    if (f.grounded && !this.wasGrounded && f.state !== 'ko') this.effects.dust(f.x, f.y);
    this.wasGrounded = f.grounded;

    // Shadow on the floor under the fighter
    this.shadow
      .setPosition(f.x, f.y)
      .setScale(f.grounded ? 1 : 0.7)
      .setAlpha(f.grounded ? 1 : 0.6);

    // Flicker while invulnerable (getting up)
    const flicker = f.invuln > 0 && Math.floor(time / 60) % 2 === 0 ? 0.35 : 1;
    const flashing = this.flashTicks > 0;
    if (this.flashTicks > 0) this.flashTicks--;
    const shakeX = f.state === 'hitstun' && f.stateFrame < 8 ? (f.stateFrame % 2 ? 2 : -2) : 0;
    const bounce = f.state === 'victory' ? -Math.abs(Math.sin(time / 180)) * 10 : 0;

    this.tag.setPosition(f.x, r.y - 6 + bounce);
    this.shield.setVisible(f.state === 'block');
    if (f.state === 'block') {
      this.shield.setPosition(f.x + f.facing * (r.w / 2 + 6), f.y).setSize(6, r.h + 8);
      this.shield.setAlpha(f.stun > 0 ? 1 : 0.55);
    }

    if (this.sprite && this.sprites) {
      this.updateSprite(f, flashing, flicker, shakeX, bounce);
      return;
    }
    this.updateRects(f, r, flashing, flicker, shakeX, bounce);
  }

  private updateSprite(
    f: FighterState,
    flashing: boolean,
    flicker: number,
    shakeX: number,
    bounce: number,
  ): void {
    const sprite = this.sprite!;
    const set = this.sprites!;
    let name = animForState(f);
    if (name === 'punch') {
      // A new punch starts at stateFrame 0: switch arms each time.
      if (f.stateFrame === 0 && this.lastPunchTick !== -2) {
        this.punchFlip = !this.punchFlip;
        this.lastPunchTick = -2;
      } else if (f.stateFrame > 0) {
        this.lastPunchTick = f.stateFrame;
      }
      if (this.punchFlip && set.anims.has('punch2')) name = 'punch2';
    }
    if (!set.anims.has(name))
      name = (FALLBACKS[name] ?? []).find((n) => set.anims.has(n)) ?? 'idle';
    const anim = set.anims.get(name)!;

    let frame: number;
    const move = f.state === 'attack' ? getMove(f.characterId, f.move) : null;
    if (move) {
      // Spread the strip evenly over the move's real duration.
      frame = Math.floor((f.stateFrame / moveTotalTicks(move)) * anim.frames);
    } else {
      const fps = anim.spec.fps > 0 ? anim.spec.fps : 10;
      frame = Math.floor((f.stateFrame * fps) / 60);
      frame = anim.spec.loop ? frame % anim.frames : frame;
    }
    frame = Phaser.Math.Clamp(frame, 0, anim.frames - 1);

    if (sprite.texture.key !== anim.key) sprite.setTexture(anim.key, frame);
    else sprite.setFrame(frame);
    sprite.setPosition(f.x + shakeX, f.y + bounce);
    sprite.setFlipX(f.facing === -1);
    sprite.setAlpha(flicker);
    if (flashing) sprite.setTintFill(0xffffff);
    else if (f.state === 'ko') sprite.setTint(0x888888);
    else sprite.clearTint();
  }

  private updateRects(
    f: FighterState,
    r: { x: number; y: number; w: number; h: number },
    flashing: boolean,
    flicker: number,
    shakeX: number,
    bounce: number,
  ): void {
    const look = lookFor(f.characterId);
    const lying = f.state === 'knockdown' || f.state === 'ko';

    if (lying && f.grounded) {
      // Lie flat: swap width and height around the feet.
      const len = r.h + 30;
      this.body.setPosition(f.x - len / 2, f.y - r.w * 0.8).setSize(len, r.w * 0.8);
      this.eye.setPosition(f.x - f.facing * (len / 2 - 10), f.y - r.w * 0.4);
      this.label.setPosition(f.x, f.y - r.w * 0.4).setAngle(0);
    } else {
      this.body.setPosition(r.x + shakeX, r.y + bounce).setSize(r.w, r.h);
      this.eye.setPosition(f.x + shakeX + f.facing * (r.w / 2 - 9), r.y + bounce + 14);
      this.label
        .setPosition(f.x + shakeX, r.y + bounce + r.h / 2)
        .setAngle(r.h < r.w * 1.6 ? 0 : -90);
    }

    this.body.setFillStyle(flashing ? 0xffffff : f.state === 'ko' ? 0x555555 : look.fill);
    for (const o of [this.body, this.eye, this.label, this.limb]) o.setAlpha(flicker);

    // Attack limb: grows during startup, full hitbox while active, shrinks in recovery.
    const move = f.state === 'attack' ? getMove(f.characterId, f.move) : null;
    if (move) {
      const hb = hitboxRect(f, move);
      const active = f.stateFrame >= move.startup && f.stateFrame < move.startup + move.active;
      const t =
        f.stateFrame < move.startup
          ? (f.stateFrame + 1) / (move.startup + 1)
          : active
            ? 1
            : Math.max(0.3, 1 - (f.stateFrame - move.startup - move.active) / move.recovery);
      const w = hb.w * t;
      const x = f.facing === 1 ? hb.x : hb.x + hb.w - w;
      this.limb.setVisible(true).setPosition(x, hb.y).setSize(w, hb.h);
      this.limb.setFillStyle(active ? 0xffffff : look.fill, active ? 1 : 0.9);
    } else {
      this.limb.setVisible(false);
    }
  }

  destroy(): void {
    for (const o of [
      this.sprite,
      this.body,
      this.limb,
      this.eye,
      this.shield,
      this.label,
      this.tag,
      this.shadow,
    ]) {
      o?.destroy();
    }
  }
}
