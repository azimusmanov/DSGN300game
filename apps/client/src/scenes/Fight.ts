import Phaser from 'phaser';
import type { InputFrame, MatchEvent, MatchState } from '@three-lives/engine';
import {
  activeHitbox,
  bodyRect,
  createMatch,
  NEUTRAL_INPUT,
  step,
  TICK_MS,
} from '@three-lives/engine';
import { DEBUG, DEV_STAGE, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { BotInput, type BotDifficulty } from '../input/bot';
import { KeyboardInput, PLAYER_KEYS } from '../input/keyboard';
import { addScreenOverlays, createBackdrop, type Backdrop } from '../render/stages';
import { DRAW_LINE, lookFor } from '../render/characterLook';
import { Effects } from '../render/effects';
import { FighterSprite } from '../render/fighterSprite';
import { Hud } from '../render/hud';
import { addText } from '../render/text';

/** Never run more than this many sim ticks in one render frame (e.g. after a tab switch). */
const MAX_STEPS_PER_FRAME = 4;

export interface FightConfig {
  player: string;
  bot: string;
  difficulty: BotDifficulty;
  stage: string;
}

const DEFAULT_CONFIG: FightConfig = {
  player: 'sidequest',
  bot: 'pioneer',
  difficulty: 'normal',
  stage: DEV_STAGE ?? 'odyssey',
};

/**
 * You vs the CPU.
 *
 * The loop: Phaser calls update() at the display's refresh rate (60, 120, ...).
 * We bank the elapsed time and run the engine in fixed 1/60 s ticks, so the
 * game plays at the same speed on every machine. Each tick: read keyboard +
 * bot → step() → collect events. Then draw. Rendering only reads state.
 */
export class FightScene extends Phaser.Scene {
  private cfg: FightConfig = DEFAULT_CONFIG;
  private state!: MatchState;
  private keyboard!: KeyboardInput;
  private bot!: BotInput;
  private views!: [FighterSprite, FighterSprite];
  private backdrop!: Backdrop;
  private effects!: Effects;
  private hud!: Hud;
  private names: [string, string] = ['YOU', 'CPU'];
  private accumulator = 0;
  private resultShown = false;
  private debugGfx?: Phaser.GameObjects.Graphics;
  private debugText?: Phaser.GameObjects.Text;
  private engineErrorLogged = false;

  constructor() {
    super('Fight');
  }

  init(data: Partial<FightConfig>): void {
    this.cfg = { ...DEFAULT_CONFIG, ...(data ?? {}) };
  }

  create(): void {
    this.state = createMatch({ p1: this.cfg.player, p2: this.cfg.bot, stageId: this.cfg.stage });
    this.accumulator = 0;
    this.resultShown = false;
    this.names = ['YOU', `CPU (${this.cfg.difficulty.toUpperCase()})`];

    this.backdrop = createBackdrop(this, this.state.stage);
    addScreenOverlays(this);
    this.effects = new Effects(this);
    this.keyboard = new KeyboardInput(this, PLAYER_KEYS);
    this.bot = new BotInput(1, this.cfg.difficulty);
    this.views = [
      new FighterSprite(this, this.state.fighters[0], this.effects),
      new FighterSprite(this, this.state.fighters[1], this.effects),
    ];
    this.hud = new Hud(this, this.state, this.names);

    addText(
      this,
      GAME_WIDTH / 2,
      GAME_HEIGHT - 8,
      'MOVE A/D or ←/→ · JUMP W/↑ · BLOCK S/↓ · PUNCH F/J · KICK G/K · SWEEP ↓+KICK · ESC MENU',
      {
        fontSize: '12px',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 3,
      },
    )
      .setOrigin(0.5, 1)
      .setDepth(60)
      .setAlpha(0.85);

    if (DEBUG) {
      this.debugGfx = this.add.graphics().setDepth(100);
      this.debugText = addText(this, 8, 440, '', { fontSize: '12px', color: '#00ff88' }).setDepth(
        100,
      );
    }

    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Title'));
    this.renderState();
  }

  update(time: number, delta: number): void {
    // Clamp delta so a long pause (tab hidden) doesn't fast-forward the match.
    this.accumulator += Math.min(delta, 250);
    const human: InputFrame = this.keyboard.read();

    let steps = 0;
    while (this.accumulator >= TICK_MS && steps < MAX_STEPS_PER_FRAME) {
      // The bot reads the state every tick, just like a player watching the screen.
      const botInput = this.safeBotRead();
      this.safeStep([human, botInput]);
      this.accumulator -= TICK_MS;
      steps++;
    }
    if (steps === MAX_STEPS_PER_FRAME) this.accumulator = 0; // drop backlog instead of spiraling

    this.backdrop.update(time, delta);
    this.renderState(time);
    if (this.state.phase === 'matchEnd' && !this.resultShown) this.showResult();
  }

  private safeBotRead(): InputFrame {
    try {
      return this.bot.read(this.state);
    } catch (err) {
      console.error('[fight] bot failed; standing still', err);
      return { ...NEUTRAL_INPUT };
    }
  }

  /** If the engine ever throws, keep the last good state instead of killing the demo. */
  private safeStep(inputs: [InputFrame, InputFrame]): void {
    try {
      this.state = step(this.state, inputs);
      for (const ev of this.state.events) this.onEvent(ev);
    } catch (err) {
      if (!this.engineErrorLogged) {
        console.error('[fight] engine step failed; holding last good state', err);
        this.engineErrorLogged = true;
      }
    }
  }

  private onEvent(ev: MatchEvent): void {
    switch (ev.type) {
      case 'hit': {
        const heavy = ev.knockdown || ev.damage >= 8;
        this.effects.hitSpark(ev.x, ev.y, heavy);
        this.effects.shake(heavy ? 'heavy' : 'light');
        this.views[ev.attacker === 0 ? 1 : 0].flash();
        if (ev.combo >= 2) this.effects.comboText(ev.x, ev.y, ev.combo);
        break;
      }
      case 'block':
        this.effects.blockSpark(ev.x, ev.y);
        break;
      case 'ko':
        this.effects.flashScreen();
        this.effects.shake('heavy');
        break;
      default:
        break;
    }
  }

  private renderState(time = 0): void {
    this.views[0].update(this.state.fighters[0], time);
    this.views[1].update(this.state.fighters[1], time);
    this.hud.update(this.state, this.names);

    if (this.debugGfx && this.debugText) {
      const g = this.debugGfx.clear();
      for (const f of this.state.fighters) {
        const r = bodyRect(f);
        g.lineStyle(1, 0x00ff88, 1).strokeRect(r.x, r.y, r.w, r.h);
        const hb = activeHitbox(f);
        if (hb) g.lineStyle(2, 0xff0044, 1).strokeRect(hb.x, hb.y, hb.w, hb.h);
        g.fillStyle(0xffff00, 1).fillCircle(f.x, f.y, 3);
      }
      const line = (i: 0 | 1) => {
        const f = this.state.fighters[i];
        return `P${i + 1} ${f.state.padEnd(9)}${(f.move ?? '').padEnd(6)} f${String(f.stateFrame).padStart(3)} x${f.x.toFixed(0)} y${f.y.toFixed(0)} hp${f.hp} stun${f.stun} inv${f.invuln}`;
      };
      this.debugText.setText(
        `tick ${this.state.tick} ${this.state.phase} hitstop ${this.state.hitstop} fps ${this.game.loop.actualFps.toFixed(0)}\n${line(0)}\n${line(1)}`,
      );
    }
  }

  /** Match over: winner's life message, then rematch or menu. */
  private showResult(): void {
    this.resultShown = true;
    const w = this.state.matchWinner;
    const winner = w === 0 || w === 1 ? this.state.fighters[w] : null;
    const look = winner ? lookFor(winner.characterId) : null;
    const cx = GAME_WIDTH / 2;

    const panel = this.add
      .rectangle(cx, 250, 700, 210, 0x07040f, 0.88)
      .setStrokeStyle(3, 0xffd23f)
      .setDepth(70);
    const title = addText(this, cx, 185, winner ? `${look!.name} WINS` : 'DRAW', {
      fontSize: '44px',
      fontStyle: 'bold',
      color: look?.css ?? '#ffffff',
      stroke: '#000000',
      strokeThickness: 6,
    })
      .setOrigin(0.5)
      .setDepth(71);
    const sub = addText(
      this,
      cx,
      232,
      winner ? (w === 0 ? 'You lived this life.' : 'The CPU picked this life for you.') : '',
      {
        fontSize: '16px',
        color: '#cfcfe6',
      },
    )
      .setOrigin(0.5)
      .setDepth(71);
    const line = addText(this, cx, 272, `"${look ? look.winLine : DRAW_LINE}"`, {
      fontSize: '24px',
      fontStyle: 'italic',
      color: '#ffffff',
    })
      .setOrigin(0.5)
      .setDepth(71);
    const prompt = addText(this, cx, 325, 'ENTER: REMATCH     ESC: MENU', {
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#ffd23f',
    })
      .setOrigin(0.5)
      .setDepth(71);
    for (const o of [panel, title, sub, line, prompt]) {
      o.setAlpha(0);
      this.tweens.add({ targets: o, alpha: 1, duration: 400 });
    }
    this.tweens.add({
      targets: prompt,
      alpha: 0.3,
      duration: 500,
      yoyo: true,
      repeat: -1,
      delay: 400,
    });

    this.input.keyboard?.once('keydown-ENTER', () => this.scene.restart(this.cfg));
  }
}
