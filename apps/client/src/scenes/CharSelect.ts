import Phaser from 'phaser';
import { padHost } from '../net/pad';
import { audio } from '../render/audio';
import { CHARACTER_IDS, getStage } from '@three-lives/engine';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import type { BotDifficulty } from '../input/bot';
import { lookFor } from '../render/characterLook';
import { portraitKey } from '../render/spriteManifest';
import { addScreenOverlays, createMenuBackdrop, type Backdrop } from '../render/stages';
import { addText, addTitle, GRADIENTS } from '../render/text';
import { fadeIn, fadeTo } from '../render/transition';
import { addControlsOverlay } from '../render/controls';

const DIFFICULTIES: BotDifficulty[] = ['easy', 'normal'];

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

    const CARD_BOTTOM = 340;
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
      box.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        if (this.choice === i) this.next();
        else {
          this.choice = i;
          this.refresh();
        }
      });
    });

    this.tagline = addText(this, cx, 378, '', {
      fontSize: '16px',
      color: '#e9dcff',
      stroke: '#000000',
      strokeThickness: 3,
    })
      .setOrigin(0.5, 0)
      .setDepth(50);
    this.gauge = addText(this, cx, 400, '', {
      fontSize: '13px',
      color: '#ffd23f',
      stroke: '#000000',
      strokeThickness: 3,
    })
      .setOrigin(0.5, 0)
      .setDepth(50);
    this.diffText = addText(this, cx, 426, '', {
      fontSize: '18px',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    })
      .setOrigin(0.5, 0)
      .setDepth(50);

    const prompt = addText(this, cx, 470, 'ENTER: CHOOSE STAGE   ·   ESC: BACK', {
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
    this.diffText.setText(`CPU: ◀ ${DIFFICULTIES[this.difficulty].toUpperCase()} ▶   (↑/↓)`);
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
