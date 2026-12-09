import Phaser from 'phaser';
import { CHARACTER_IDS } from '@three-lives/engine';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import type { BotDifficulty } from '../input/bot';
import { StageBackdrop } from '../render/backdrop';
import { lookFor } from '../render/characterLook';
import { PORTRAIT_HEIGHT, portraitKey } from '../render/spriteManifest';
import { addText } from '../render/text';
import type { FightConfig } from './Fight';

const DIFFICULTIES: BotDifficulty[] = ['easy', 'normal'];

/**
 * Title + quick setup: pick your life (←/→), pick CPU difficulty (↑/↓), ENTER.
 * The CPU plays one of the other two lives at random.
 * (Step 5 can split this into proper mode/name/character-select screens.)
 */
export class TitleScene extends Phaser.Scene {
  private choice = 0;
  private difficulty = 1;
  private cards: {
    box: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image;
    name: Phaser.GameObjects.Text;
    /** Scale when selected; unselected cards are drawn smaller. */
    baseScale: number;
  }[] = [];
  private tagline!: Phaser.GameObjects.Text;
  private diffText!: Phaser.GameObjects.Text;
  private backdrop!: StageBackdrop;

  constructor() {
    super('Title');
  }

  create(): void {
    const cx = GAME_WIDTH / 2;
    this.cards = [];
    this.backdrop = new StageBackdrop(this, {
      id: 'title',
      width: GAME_WIDTH,
      height: GAME_HEIGHT,
      groundY: 470,
      spawnX: [0, 0],
      platforms: [],
    });

    const title = addText(this, cx, 78, 'THREE LIVES', {
      fontSize: '92px',
      fontStyle: 'bold',
      color: '#ffd23f',
      stroke: '#d7263d',
      strokeThickness: 12,
    })
      .setOrigin(0.5)
      .setDepth(50);
    this.tweens.add({
      targets: title,
      y: 84,
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    addText(this, cx, 140, 'THREE POSSIBLE FUTURES.  CHOOSE YOUR LIFE.', {
      fontSize: '22px',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    })
      .setOrigin(0.5)
      .setDepth(50);

    CHARACTER_IDS.forEach((id, i) => {
      const look = lookFor(id);
      const x = cx + (i - 1) * 210;
      // Portrait art if it exists (assets/portraits/<id>.png), else a placeholder box.
      const CARD_BOTTOM = 380;
      let box: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image;
      let baseScale: number;
      if (this.textures.exists(portraitKey(id))) {
        baseScale = 205 / PORTRAIT_HEIGHT;
        box = this.add.image(x, CARD_BOTTOM, portraitKey(id)).setOrigin(0.5, 1).setDepth(50);
      } else {
        baseScale = 1.2;
        box = this.add
          .rectangle(x, CARD_BOTTOM, 60, 100, look.fill)
          .setOrigin(0.5, 1)
          .setStrokeStyle(3, look.stroke)
          .setDepth(50);
      }
      const name = addText(this, x, CARD_BOTTOM + 8, look.name, {
        fontSize: '15px',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 4,
      })
        .setOrigin(0.5, 0)
        .setDepth(50);
      this.cards.push({ box, name, baseScale });
    });

    this.tagline = addText(this, cx, 412, '', {
      fontSize: '15px',
      color: '#e9dcff',
      stroke: '#000000',
      strokeThickness: 3,
    })
      .setOrigin(0.5, 0)
      .setDepth(50);

    this.diffText = addText(this, cx, 438, '', {
      fontSize: '18px',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    })
      .setOrigin(0.5, 0)
      .setDepth(50);

    const prompt = addText(this, cx, 480, 'PRESS ENTER TO FIGHT', {
      fontSize: '26px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#d7263d',
      strokeThickness: 6,
    })
      .setOrigin(0.5)
      .setDepth(50);
    this.tweens.add({ targets: prompt, alpha: 0.25, duration: 500, yoyo: true, repeat: -1 });

    addText(
      this,
      cx,
      GAME_HEIGHT - 10,
      'MOVE A/D ←/→ · JUMP W/↑ (x2 in air) · BLOCK S/↓ · PUNCH F/J · KICK G/K · SWEEP ↓+KICK · DROP ↓+JUMP',
      { fontSize: '12px', color: '#ffffff', stroke: '#000000', strokeThickness: 3 },
    )
      .setOrigin(0.5, 1)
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
    kb?.once('keydown-ENTER', () => this.start());
    kb?.once('keydown-SPACE', () => this.start());
    this.cards.forEach((c, i) =>
      c.box.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        if (this.choice === i) this.start();
        else {
          this.choice = i;
          this.refresh();
        }
      }),
    );
    this.refresh();
  }

  private refresh(): void {
    this.cards.forEach((c, i) => {
      const on = i === this.choice;
      c.box.setScale(on ? c.baseScale : c.baseScale * 0.8);
      if (c.box instanceof Phaser.GameObjects.Image) c.box.setTint(on ? 0xffffff : 0x5a5a6a);
      else c.box.setAlpha(on ? 1 : 0.5);
      c.name.setAlpha(on ? 1 : 0.5).setColor(on ? '#ffd23f' : '#ffffff');
    });
    this.tagline.setText(lookFor(CHARACTER_IDS[this.choice]).tagline);
    const d = DIFFICULTIES[this.difficulty].toUpperCase();
    this.diffText.setText(`CPU: ◀ ${d} ▶   (↑/↓ to change)`);
  }

  private start(): void {
    const player = CHARACTER_IDS[this.choice];
    const others = CHARACTER_IDS.filter((id) => id !== player);
    const cfg: FightConfig = {
      player,
      bot: others[Math.floor(Math.random() * others.length)],
      difficulty: DIFFICULTIES[this.difficulty],
    };
    this.scene.start('Fight', cfg);
  }

  update(time: number, delta: number): void {
    this.backdrop.update(time, delta);
  }
}
