import Phaser from 'phaser';
import { audio } from '../render/audio';
import { getStage } from '@three-lives/engine';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { lookFor } from '../render/characterLook';
import {
  addScreenOverlays,
  createBackdrop,
  ensureStageThumbs,
  STAGE_LOOKS,
  stageThumbKey,
  type Backdrop,
} from '../render/stages';
import { addText, addTitle, GRADIENTS } from '../render/text';
import type { MatchSetup } from './CharSelect';
import type { FightConfig } from './Fight';
import { fadeIn, fadeTo } from '../render/transition';
import { addControlsOverlay } from '../render/controls';

/** Only the album-cover stages are selectable (Suburbs / City Hall stay in the engine). */
const STAGE_IDS = [
  'show',
  'odyssey',
  'office',
  'stoop',
  'deathrace',
  'eternalatake',
  'letgo',
  'believers',
] as const;
/** Cover grid: 3 columns x 2 rows of square album covers; RANDOM is the 6th tile. */
const THUMB_W = 90;
const THUMB_H = 90;
const COLS = 3;
const GRID_TOP = 140;
const COL_GAP = 150;
const ROW_GAP = 122;
const RANDOM = STAGE_IDS.length; // index of the "?" card
/** Grid slot of a card: albums fill the 3x3 grid around the centre; RANDOM sits in the middle. */
const CENTER = 4;
const slotOf = (i: number) => (i === RANDOM ? CENTER : i < CENTER ? i : i + 1);
const cardAt = (slot: number) => (slot === CENTER ? RANDOM : slot < CENTER ? slot : slot - 1);
const ROULETTE_MS = 3000;

interface Card {
  frame: Phaser.GameObjects.Rectangle;
  art: Phaser.GameObjects.Image | Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
}

/**
 * Stage select. The background is a live preview of the highlighted stage.
 * Cards: the 4 stages + "?" (random). Confirming "?" spins a 3-second roulette
 * that slows down, lands on a stage, then the fight starts.
 */
export class StageSelectScene extends Phaser.Scene {
  private setup!: MatchSetup;
  private choice = 0;
  private cards: Card[] = [];
  private backdrop?: Backdrop;
  private previewId = '';
  private nameText!: Phaser.GameObjects.Text;
  private infoText!: Phaser.GameObjects.Text;
  private locked = false;
  private shuffleTimer = 0;

  constructor() {
    super('StageSelect');
  }

  init(data: Partial<MatchSetup>): void {
    this.setup = {
      player: data?.player ?? 'sidequest',
      bot: data?.bot ?? 'pioneer',
      difficulty: data?.difficulty ?? 'normal',
    };
    this.locked = false;
    this.previewId = '';
    this.backdrop = undefined;
  }

  create(): void {
    fadeIn(this);
    addControlsOverlay(this);
    const cx = GAME_WIDTH / 2;
    audio.lobbyMusic(this);
    this.cards = [];
    ensureStageThumbs(this, THUMB_W, THUMB_H);
    addScreenOverlays(this, 0.7);

    // Readability bands
    this.add.rectangle(0, 0, GAME_WIDTH, 128, 0x000000, 0.55).setOrigin(0).setDepth(40);
    this.add
      .rectangle(
        GAME_WIDTH / 2,
        GRID_TOP + (3 * ROW_GAP) / 2 - 6,
        COLS * COL_GAP + 40,
        3 * ROW_GAP + 10,
        0x000000,
        0.55,
      )
      .setOrigin(0.5)
      .setDepth(45)
      .setOrigin(0)
      .setDepth(40);

    addTitle(this, cx, 30, 'CHOOSE YOUR STAGE', 32, GRADIENTS.gold, {}).setOrigin(0.5).setDepth(50);
    const you = lookFor(this.setup.player);
    const cpu = lookFor(this.setup.bot);
    addText(this, cx, 62, `YOU: ${you.name}   vs   CPU: ${cpu.name}`, {
      fontSize: '14px',
      color: '#cfcfe6',
    })
      .setOrigin(0.5)
      .setDepth(50);
    this.nameText = addText(this, cx, 90, '', {
      fontSize: '28px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 5,
    })
      .setOrigin(0.5)
      .setDepth(50);
    this.infoText = addText(this, cx, 114, '', { fontSize: '13px', color: '#ffd23f' })
      .setOrigin(0.5)
      .setDepth(50);

    // Cards
    const ids = [...STAGE_IDS, 'random'];
    ids.forEach((id, i) => {
      const slot = slotOf(i);
      const x = cx + ((slot % COLS) - (COLS - 1) / 2) * COL_GAP;
      const CARD_Y = GRID_TOP + Math.floor(slot / COLS) * ROW_GAP + THUMB_H / 2;
      const frame = this.add
        .rectangle(x, CARD_Y, THUMB_W + 8, THUMB_H + 8, 0x000000, 1)
        .setStrokeStyle(3, 0x555566)
        .setDepth(50);
      const art =
        id === 'random'
          ? addText(this, x, CARD_Y, '?', {
              fontSize: '64px',
              fontStyle: 'bold',
              color: '#ffd23f',
              stroke: '#d7263d',
              strokeThickness: 8,
            }).setOrigin(0.5)
          : this.add.image(x, CARD_Y, stageThumbKey(id));
      art.setDepth(51);
      const label = addText(
        this,
        x,
        CARD_Y + THUMB_H / 2 + 9,
        id === 'random' ? 'RANDOM' : STAGE_LOOKS[id].name,
        {
          fontSize: '10px',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 3,
        },
      )
        .setOrigin(0.5, 0)
        .setDepth(51);
      // Long album names shrink to fit under the card.
      if (label.width > COL_GAP - 8) label.setScale((COL_GAP - 8) / label.width);
      frame.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        if (this.locked) return;
        if (this.choice === i) this.confirm();
        else this.select(i);
      });
      this.cards.push({ frame, art, label });
    });

    addText(this, cx, GAME_HEIGHT - 10, 'ARROWS CHOOSE · ENTER FIGHT · ESC BACK', {
      fontSize: '13px',
      color: '#cfcfe6',
    })
      .setOrigin(0.5, 1)
      .setDepth(50);

    const kb = this.input.keyboard;
    const move = (d: number) => {
      if (this.locked) return;
      const n = this.cards.length;
      this.select(cardAt((slotOf(this.choice) + d + n) % n));
    };
    kb?.on('keydown-LEFT', () => move(-1));
    kb?.on('keydown-A', () => move(-1));
    kb?.on('keydown-RIGHT', () => move(1));
    kb?.on('keydown-D', () => move(1));
    kb?.on('keydown-UP', () => move(-COLS));
    kb?.on('keydown-W', () => move(-COLS));
    kb?.on('keydown-DOWN', () => move(COLS));
    kb?.on('keydown-S', () => move(COLS));
    kb?.on('keydown-ENTER', () => this.confirm());
    kb?.on('keydown-SPACE', () => this.confirm());
    kb?.on('keydown-ESC', () => {
      if (!this.locked) fadeTo(this, 'CharSelect', this.setup);
    });

    this.select(this.choice);
  }

  private select(i: number): void {
    this.choice = i;
    this.highlight(i);
    if (i === RANDOM) {
      this.nameText.setText('RANDOM');
      this.infoText.setText('LET FATE DECIDE');
      this.shuffleTimer = 0; // shuffle preview starts immediately
    } else {
      this.showStage(STAGE_IDS[i]);
    }
  }

  /** Visual highlight. `pulse` adds a little pop (used by the roulette). */
  private highlight(i: number, pulse = false): void {
    this.cards.forEach((c, k) => {
      const on = k === i;
      const scale = on ? 1.1 : 0.94;
      c.frame.setStrokeStyle(on ? 4 : 3, on ? 0xffd23f : 0x555566).setScale(scale);
      c.art.setScale(scale).setAlpha(on ? 1 : 0.55);
      c.label.setColor(on ? '#ffd23f' : '#ffffff').setAlpha(on ? 1 : 0.6);
    });
    if (pulse) {
      const c = this.cards[i];
      this.tweens.add({ targets: [c.frame, c.art], scale: 1.2, duration: 70, yoyo: true });
    }
  }

  /** Swap the live background to this stage and show its info. */
  private showStage(id: string): void {
    const look = STAGE_LOOKS[id];
    this.nameText.setText(look.name);
    const stage = getStage(id);
    const n = stage.platforms.length;
    const layout = n === 0 ? 'NO PLATFORMS' : `${n} PLATFORMS`;
    const owner = look.owner ? `HOME OF ${lookFor(look.owner).name}` : 'NEUTRAL GROUND';
    this.infoText.setText(`${owner}  ·  ${look.blurb.toUpperCase()}  ·  ${layout}`);
    if (this.previewId === id) return;
    this.backdrop?.destroy();
    this.backdrop = createBackdrop(this, stage);
    this.previewId = id;
  }

  private confirm(): void {
    if (this.locked) return;
    if (this.choice === RANDOM) {
      this.spinRoulette();
    } else {
      this.locked = true;
      this.land(this.choice);
    }
  }

  /** Spin through stages for ~3 s, slowing down, then land on one. */
  private spinRoulette(): void {
    this.locked = true;
    const start = this.time.now;
    let idx = Math.floor(Math.random() * STAGE_IDS.length);
    const tick = () => {
      const elapsed = this.time.now - start;
      if (elapsed >= ROULETTE_MS) {
        this.land(idx);
        return;
      }
      let next = idx;
      while (next === idx) next = Math.floor(Math.random() * STAGE_IDS.length);
      idx = next;
      this.highlight(idx, true);
      this.cards[RANDOM].frame.setStrokeStyle(3, 0xffd23f);
      this.showStage(STAGE_IDS[idx]);
      const p = elapsed / ROULETTE_MS;
      this.time.delayedCall(55 + 420 * p * p, tick); // slows down as time runs out
    };
    tick();
  }

  private land(idx: number): void {
    const id = STAGE_IDS[idx];
    this.highlight(idx);
    this.showStage(id);
    this.cameras.main.flash(180, 255, 255, 255);
    const c = this.cards[idx];
    this.tweens.add({
      targets: [c.frame, c.art],
      scale: 1.3,
      duration: 160,
      yoyo: true,
      repeat: 1,
    });
    const banner = addTitle(
      this,
      GAME_WIDTH / 2,
      250,
      `${STAGE_LOOKS[id].name}!`,
      52,
      GRADIENTS.neon,
      {},
    )
      .setOrigin(0.5)
      .setDepth(60)
      .setAlpha(0);
    const fit = Math.min(1, (GAME_WIDTH - 40) / banner.width);
    banner.setScale(2 * fit);
    this.tweens.add({ targets: banner, scale: fit, alpha: 1, duration: 260, ease: 'Back.easeOut' });
    this.time.delayedCall(1100, () => {
      const cfg: FightConfig = { ...this.setup, stage: id };
      fadeTo(this, 'Fight', cfg);
    });
  }

  update(time: number, delta: number): void {
    this.backdrop?.update(time, delta);
    // While "?" is highlighted (and not spinning), shuffle the preview slowly.
    if (this.choice === RANDOM && !this.locked) {
      this.shuffleTimer -= delta;
      if (this.shuffleTimer <= 0) {
        this.shuffleTimer = 900;
        const others = STAGE_IDS.filter((s) => s !== this.previewId);
        const id = others[Math.floor(Math.random() * others.length)];
        if (this.previewId !== id) {
          this.backdrop?.destroy();
          this.backdrop = createBackdrop(this, getStage(id));
          this.previewId = id;
        }
      }
    }
  }
}
