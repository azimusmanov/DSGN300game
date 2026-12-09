import Phaser from 'phaser';
import { CHARACTER_IDS } from '@three-lives/engine';
import { GAME_WIDTH } from '../config';
import { lookFor } from '../render/characterLook';
import { FALLBACKS } from '../render/fighterSprite';
import { animNamesFor, spriteSetFor } from '../render/spriteManifest';
import { addText } from '../render/text';
import { fadeIn, fadeTo } from '../render/transition';

const COLS = 6;
const CELL_W = 153;
const CELL_H = 150;
const SCALE = 1;

/**
 * Dev tool: every animation in the manifest for one character, playing side by
 * side at its real fps, with frame counts. Missing sheets say which pose the
 * game falls back to.
 */
export class AnimViewerScene extends Phaser.Scene {
  private character = 'sidequest';
  private cells: {
    sprite?: Phaser.GameObjects.Sprite;
    frames: number;
    fps: number;
    loop: boolean;
  }[] = [];
  private elapsed = 0;

  constructor() {
    super('AnimViewer');
  }

  init(data: { character?: string }): void {
    if (data?.character) this.character = data.character;
  }

  create(): void {
    fadeIn(this);
    this.cameras.main.setBackgroundColor('#101418');
    this.cells = [];
    this.elapsed = 0;
    const look = lookFor(this.character);
    const set = spriteSetFor(this, this.character);
    const names = animNamesFor(this.character);
    const loaded = names.filter((n) => set?.anims.has(n)).length;

    addText(this, 20, 14, `ANIMATION VIEWER · ${look.name}`, {
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#7fdc9a',
    });
    addText(
      this,
      GAME_WIDTH - 20,
      18,
      `${loaded}/${names.length} sheets loaded   ←/→ character   ESC back`,
      { fontSize: '13px', color: '#8a96a0' },
    ).setOrigin(1, 0);
    if (!set) {
      addText(
        this,
        20,
        40,
        'No idle.png yet, so this character still draws as a rectangle in game.',
        {
          fontSize: '13px',
          color: '#e0a060',
        },
      );
    }

    names.forEach((name, i) => {
      const x = 22 + (i % COLS) * CELL_W;
      const y = 64 + Math.floor(i / COLS) * CELL_H;
      this.add
        .rectangle(x, y, CELL_W - 8, CELL_H - 8, 0x182028)
        .setOrigin(0)
        .setStrokeStyle(1, 0x2a3440);
      const anim = set?.anims.get(name);
      if (anim) {
        // Ground line + feet anchor guide
        this.add.rectangle(x + 8, y + CELL_H - 30, CELL_W - 24, 1, 0x3a4a58).setOrigin(0);
        const sprite = this.add
          .sprite(x + (CELL_W - 8) / 2, y + CELL_H - 30, anim.key, 0)
          .setOrigin(0.5, 1)
          .setScale(SCALE);
        this.cells.push({
          sprite,
          frames: anim.frames,
          fps: anim.spec.fps > 0 ? anim.spec.fps : 8,
          loop: anim.spec.loop || anim.spec.fps === 0,
        });
        addText(
          this,
          x + 6,
          y + CELL_H - 26,
          `${name}  ·  ${anim.frames}f @ ${anim.spec.fps || 'move'}`,
          {
            fontSize: '12px',
            color: '#d7dde2',
          },
        );
      } else {
        const fb =
          (FALLBACKS[name] ?? []).find((n) => set?.anims.has(n)) ?? (set ? 'idle' : 'rectangle');
        addText(this, x + 6, y + CELL_H - 26, `${name}`, { fontSize: '12px', color: '#d7dde2' });
        addText(this, x + (CELL_W - 8) / 2, y + 50, `missing\n→ shows ${fb}`, {
          fontSize: '12px',
          color: '#e0a060',
          align: 'center',
        }).setOrigin(0.5);
        this.cells.push({ frames: 0, fps: 0, loop: false });
      }
    });

    const kb = this.input.keyboard;
    const go = (d: number) => {
      const i = CHARACTER_IDS.indexOf(this.character as (typeof CHARACTER_IDS)[number]);
      const next = CHARACTER_IDS[(i + d + CHARACTER_IDS.length) % CHARACTER_IDS.length];
      this.scene.restart({ character: next });
    };
    kb?.on('keydown-LEFT', () => go(-1));
    kb?.on('keydown-RIGHT', () => go(1));
    kb?.on('keydown-ESC', () => fadeTo(this, 'DevMenu'));
  }

  update(_time: number, delta: number): void {
    this.elapsed += delta;
    for (const c of this.cells) {
      if (!c.sprite || c.frames <= 1) continue;
      const f = Math.floor((this.elapsed / 1000) * c.fps);
      // Non-looping animations hold the last frame for a beat, then replay.
      const frame = c.loop ? f % c.frames : Math.min(c.frames - 1, f % (c.frames + 6));
      c.sprite.setFrame(frame);
    }
  }
}
