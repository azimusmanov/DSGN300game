import Phaser from 'phaser';
import { padHost } from '../net/pad';
import { audio } from '../render/audio';
import { CHARACTER_IDS, getCharacterStats, getStage } from '@three-lives/engine';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import type { BotDifficulty } from '../input/bot';
import { lookFor } from '../render/characterLook';
import { portraitKey } from '../render/spriteManifest';
import { addScreenOverlays, createMenuBackdrop, type Backdrop } from '../render/stages';
import { addText, addTitle, GRADIENTS } from '../render/text';
import { fadeIn, fadeTo } from '../render/transition';
import { addControlsOverlay } from '../render/controls';

const DIFFICULTIES: BotDifficulty[] = ['easy', 'normal'];

/** Stat-card bars, read live from the engine data (base.json + character JSON). */
const STATS = [
  { label: 'HP', get: (id: string) => getCharacterStats(id).maxHp, fmt: (v: number) => `${v}` },
  {
    label: 'SPEED',
    get: (id: string) => getCharacterStats(id).movement.walkSpeed,
    fmt: (v: number) => v.toFixed(1),
  },
  {
    label: 'JUMP',
    get: (id: string) => getCharacterStats(id).movement.jumpVelocity,
    fmt: (v: number) => v.toFixed(1),
  },
];
const SEGMENTS = 10;
/** 4–10 segments: the lowest of the three lives gets 4, the highest 10 (differences show). */
function segments(get: (id: string) => number, id: string): number {
  const all = CHARACTER_IDS.map(get);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  return hi === lo ? 7 : 4 + Math.round((6 * (get(id) - lo)) / (hi - lo));
}

/** What character select hands to stage select. */
export interface MatchSetup {
  player: string;
  bot: string;
  difficulty: BotDifficulty;
}

/**
 * Pick your life (←/→) and CPU difficulty (↑/↓), ENTER → stage select.
 * The CPU plays one of the other two lives at random.
 */
export class CharSelectScene extends Phaser.Scene {
  private choice = 0;
  private difficulty = 1;
  private cards: {
    box: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image;
    name: Phaser.GameObjects.Text;
    baseScale: number;
  }[] = [];
  private tagline!: Phaser.GameObjects.Text;
  private gauge!: Phaser.GameObjects.Text;
  private diffText!: Phaser.GameObjects.Text;
  private backdrop?: Backdrop;
  private card: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('CharSelect');
  }

  init(data: Partial<MatchSetup>): void {
    // Coming back from stage select keeps your previous picks.
    const idx = CHARACTER_IDS.indexOf(data?.player as (typeof CHARACTER_IDS)[number]);
    if (idx >= 0) this.choice = idx;
    if (data?.difficulty) this.difficulty = Math.max(0, DIFFICULTIES.indexOf(data.difficulty));
  }

  create(): void {
    fadeIn(this);
    addControlsOverlay(this);
    const cx = GAME_WIDTH / 2;
    audio.lobbyMusic(this);
    audio.ambience(this, null);
    this.cards = [];
    // Menus use the Odyssey without platforms (they'd cut through the portraits).
    this.backdrop = createMenuBackdrop(this);
    addScreenOverlays(this);
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.35).setOrigin(0).setDepth(40);

    addTitle(this, cx, 36, 'CHOOSE YOUR LIFE', 36, GRADIENTS.gold, {}).setOrigin(0.5).setDepth(50);

    const CARD_BOTTOM = 318;
    CHARACTER_IDS.forEach((id, i) => {
      const look = lookFor(id);
      const x = cx + (i - 1) * 260;
      let box: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image;
      let baseScale: number;
      if (this.textures.exists(portraitKey(id))) {
        baseScale = 1;
        box = this.add.image(x, CARD_BOTTOM, portraitKey(id)).setOrigin(0.5, 1);
      } else {
        baseScale = 1.6;
        box = this.add
          .rectangle(x, CARD_BOTTOM, 60, 100, look.fill)
          .setOrigin(0.5, 1)
          .setStrokeStyle(3, look.stroke);
      }
      box.setDepth(50);
      this.add.ellipse(x, CARD_BOTTOM + 2, 120, 14, 0x000000, 0.4).setDepth(49);
      const name = addText(this, x, CARD_BOTTOM + 10, look.name, {
        fontSize: '17px',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 4,
      })
        .setOrigin(0.5, 0)
        .setDepth(50);
      this.cards.push({ box, name, baseScale });
      // Hovering a portrait highlights it (the stat card follows).
      box.setInteractive({ useHandCursor: true }).on('pointerover', () => {
        if (this.choice !== i) {
          this.choice = i;
          this.refresh();
        }
      });
      box.on('pointerdown', () => {
        if (this.choice === i) this.next();
        else {
          this.choice = i;
          this.refresh();
        }
      });
    });

    this.tagline = addText(this, cx, 350, '', {
      fontSize: '16px',
      color: '#e9dcff',
      stroke: '#000000',
      strokeThickness: 3,
    })
      .setOrigin(0.5, 0)
      .setDepth(50);
    this.gauge = addText(this, cx, -100, '', {
      fontSize: '13px',
      color: '#ffd23f',
      stroke: '#000000',
      strokeThickness: 3,
    })
      .setOrigin(0.5, 0)
      .setDepth(50);
    this.diffText = addText(this, cx, 452, '', {
      fontSize: '18px',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    })
      .setOrigin(0.5, 0)
      .setDepth(50);

    const prompt = addText(this, cx, 490, 'ENTER: CHOOSE STAGE   ·   ESC: BACK', {
      fontSize: '20px',
      fontStyle: 'bold',
      stroke: '#d7263d',
      strokeThickness: 5,
    })
      .setOrigin(0.5)
      .setDepth(50);
    this.tweens.add({ targets: prompt, alpha: 0.35, duration: 600, yoyo: true, repeat: -1 });

    // Controls card
    this.add.rectangle(cx, GAME_HEIGHT - 20, 900, 26, 0x000000, 0.6).setDepth(49);
    addText(
      this,
      cx,
      GAME_HEIGHT - 20,
      'MOVE A/D ←/→ · JUMP W/↑ (x2 in air) · BLOCK S/↓ · PUNCH F/J · KICK G/K · SWEEP ↓+KICK · DROP ↓+JUMP',
      { fontSize: '12px', color: '#ffffff' },
    )
      .setOrigin(0.5)
      .setDepth(50);

    const kb = this.input.keyboard;
    const move = (d: number) => {
      this.choice = (this.choice + d + CHARACTER_IDS.length) % CHARACTER_IDS.length;
      this.refresh();
    };
    const diff = () => {
      this.difficulty = (this.difficulty + 1) % DIFFICULTIES.length;
      this.refresh();
    };
    kb?.on('keydown-LEFT', () => move(-1));
    kb?.on('keydown-A', () => move(-1));
    kb?.on('keydown-RIGHT', () => move(1));
    kb?.on('keydown-D', () => move(1));
    kb?.on('keydown-UP', diff);
    kb?.on('keydown-W', diff);
    kb?.on('keydown-DOWN', diff);
    kb?.on('keydown-S', diff);
    kb?.once('keydown-ENTER', () => this.next());
    kb?.once('keydown-SPACE', () => this.next());
    kb?.once('keydown-ESC', () => fadeTo(this, 'Title'));
    this.refresh();
  }

  private refresh(): void {
    padHost.setCharacter(CHARACTER_IDS[this.choice]);
    this.cards.forEach((c, i) => {
      const on = i === this.choice;
      c.box.setScale(on ? c.baseScale : c.baseScale * 0.78);
      if (c.box instanceof Phaser.GameObjects.Image) c.box.setTint(on ? 0xffffff : 0x55556a);
      else c.box.setAlpha(on ? 1 : 0.5);
      c.name.setAlpha(on ? 1 : 0.55).setColor(on ? '#ffd23f' : '#ffffff');
    });
    const look = lookFor(CHARACTER_IDS[this.choice]);
    this.tagline.setText(look.tagline);
    this.gauge.setText(`HIGH ${look.gauge}`);
    this.drawCard(CHARACTER_IDS[this.choice]);
    this.diffText.setText(`CPU: ◀ ${DIFFICULTIES[this.difficulty].toUpperCase()} ▶   (↑/↓)`);
  }

  /** Compact stat card under the portraits: role, HP / SPEED / JUMP bars, both specials. */
  private drawCard(id: string): void {
    this.card.forEach((o) => o.destroy());
    this.card = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.card.push(o), o);
    const cx = GAME_WIDTH / 2;
    const look = lookFor(id);
    const top = 374;
    const w = 620;
    const h = 72;
    const left = cx - w / 2;
    const accent = Phaser.Display.Color.HexStringToColor(look.css).color;
    add(
      this.add
        .rectangle(cx, top + h / 2, w, h, 0x0a0614, 0.82)
        .setStrokeStyle(2, accent, 0.9)
        .setDepth(50),
    );
    add(this.add.rectangle(cx, top + 1, w, 3, accent, 0.9).setDepth(51));
    const txt = (x: number, y: number, t: string, size: number, color: string, ox = 0) =>
      add(
        addText(this, x, y, t, {
          fontSize: `${size}px`,
          color,
          stroke: '#000000',
          strokeThickness: 3,
        })
          .setOrigin(ox, 0.5)
          .setDepth(51),
      );
    // Left: role + gauge, then three pixel bars.
    txt(
      left + 14,
      top + 14,
      `${(look.role ?? '').toUpperCase()}  ·  HIGH ${look.gauge}`,
      12,
      '#ffd23f',
    );
    STATS.forEach((s, i) => {
      const y = top + 32 + i * 14;
      txt(left + 14, y, s.label, 11, '#cbb8ff');
      const n = segments(s.get, id);
      for (let k = 0; k < SEGMENTS; k++)
        add(
          this.add
            .rectangle(left + 70 + k * 14, y, 11, 8, k < n ? accent : 0x2a2140, k < n ? 1 : 0.9)
            .setDepth(51),
        );
      txt(left + 70 + SEGMENTS * 14 + 4, y, s.fmt(s.get(id)), 11, '#fff3d6');
    });
    // Right: specials with damage and cooldown.
    const rx = cx + 20;
    add(this.add.rectangle(cx + 6, top + h / 2, 2, h - 16, 0x4e2a84).setDepth(51));
    txt(rx, top + 14, 'SPECIALS', 11, '#cbb8ff');
    (['special1', 'special2'] as const).forEach((m, i) => {
      const mv = getCharacterStats(id).moves[m];
      if (!mv) return;
      const y = top + 34 + i * 20;
      txt(rx, y, `${i === 0 ? 'H' : '↓+H'}`, 11, '#9a8cc0');
      txt(rx + 34, y, (mv.name ?? m).toUpperCase(), 13, '#fff3d6');
      txt(
        left + w - 14,
        y,
        `${mv.damage} dmg · ${Math.round((mv.cooldown ?? 0) / 6) / 10}s`,
        12,
        '#7fffd4',
        1,
      );
    });
  }

  private next(): void {
    const player = CHARACTER_IDS[this.choice];
    const others = CHARACTER_IDS.filter((id) => id !== player);
    const setup: MatchSetup = {
      player,
      bot: others[Math.floor(Math.random() * others.length)],
      difficulty: DIFFICULTIES[this.difficulty],
    };
    fadeTo(this, 'StageSelect', setup);
  }

  update(time: number, delta: number): void {
    this.backdrop?.update(time, delta);
  }
}
