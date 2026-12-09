import Phaser from 'phaser';
import type { InputFrame, MatchState } from '@three-lives/engine';
import { bodyRect, createMatch, step, TICK_MS } from '@three-lives/engine';
import { DEBUG, FONT, GAME_WIDTH } from '../config';
import { KeyboardInput, P1_KEYS, P2_KEYS } from '../input/keyboard';
import { FighterSprite } from '../render/fighterSprite';
import { drawStage } from '../render/stageView';

/** Never run more than this many sim ticks in one render frame (e.g. after a tab switch). */
const MAX_STEPS_PER_FRAME = 4;

/**
 * Step 2 sandbox: two players move around one stage. No attacks yet.
 *
 * The loop: Phaser calls update() at the display's refresh rate (60, 120, ...).
 * We bank the elapsed time and run the engine in fixed 1/60s ticks, so the
 * game plays at the same speed on every machine. Rendering only reads state.
 */
export class FightScene extends Phaser.Scene {
  private state!: MatchState;
  private inputs!: [KeyboardInput, KeyboardInput];
  private views!: [FighterSprite, FighterSprite];
  private accumulator = 0;
  private debugGfx?: Phaser.GameObjects.Graphics;
  private debugText?: Phaser.GameObjects.Text;
  private engineErrorLogged = false;

  constructor() {
    super('Fight');
  }

  create(): void {
    this.state = createMatch({ p1: 'standard', p2: 'pioneer' });
    this.accumulator = 0;

    drawStage(this, this.state.stage);
    this.inputs = [new KeyboardInput(this, P1_KEYS), new KeyboardInput(this, P2_KEYS)];
    this.views = [
      new FighterSprite(this, this.state.fighters[0]),
      new FighterSprite(this, this.state.fighters[1]),
    ];

    this.add
      .text(GAME_WIDTH / 2, 14, 'SANDBOX · MOVEMENT ONLY', {
        fontFamily: FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffd23f',
      })
      .setOrigin(0.5, 0);
    this.add
      .text(
        GAME_WIDTH / 2,
        38,
        'P1: A/D move · W jump · S crouch      P2: ←/→ move · ↑ jump · ↓ crouch\n' +
          'Double jump in the air · Down+Jump drops through a platform · ESC: title',
        { fontFamily: FONT, fontSize: '13px', color: '#cfcfe6', align: 'center' },
      )
      .setOrigin(0.5, 0);

    if (DEBUG) {
      this.debugGfx = this.add.graphics().setDepth(100);
      this.debugText = this.add
        .text(8, 500, '', { fontFamily: FONT, fontSize: '12px', color: '#00ff88' })
        .setDepth(100);
    }

    this.input.keyboard?.once('keydown-ESC', () => this.scene.start('Title'));
    this.renderState();
  }

  update(_time: number, delta: number): void {
    // Clamp delta so a long pause (tab hidden) doesn't fast-forward the match.
    this.accumulator += Math.min(delta, 250);
    const frameInputs: [InputFrame, InputFrame] = [this.inputs[0].read(), this.inputs[1].read()];

    let steps = 0;
    while (this.accumulator >= TICK_MS && steps < MAX_STEPS_PER_FRAME) {
      this.safeStep(frameInputs);
      this.accumulator -= TICK_MS;
      steps++;
    }
    if (steps === MAX_STEPS_PER_FRAME) this.accumulator = 0; // drop backlog instead of spiraling

    this.renderState();
  }

  /** If the engine ever throws, keep the last good state instead of killing the demo. */
  private safeStep(inputs: [InputFrame, InputFrame]): void {
    try {
      this.state = step(this.state, inputs);
    } catch (err) {
      if (!this.engineErrorLogged) {
        console.error('[fight] engine step failed; holding last good state', err);
        this.engineErrorLogged = true;
      }
    }
  }

  private renderState(): void {
    this.views[0].update(this.state.fighters[0]);
    this.views[1].update(this.state.fighters[1]);

    if (this.debugGfx && this.debugText) {
      const g = this.debugGfx.clear();
      g.lineStyle(1, 0x00ff88, 1);
      for (const f of this.state.fighters) {
        const r = bodyRect(f);
        g.strokeRect(r.x, r.y, r.w, r.h);
        g.fillStyle(0xffff00, 1).fillCircle(f.x, f.y, 3);
      }
      const line = (i: 0 | 1) => {
        const f = this.state.fighters[i];
        return `P${i + 1} ${f.state.padEnd(6)} f${String(f.stateFrame).padStart(3)} x${f.x.toFixed(1)} y${f.y.toFixed(1)} vy${f.vy.toFixed(1)} jumps${f.jumpsUsed}`;
      };
      this.debugText.setText(
        `tick ${this.state.tick}  fps ${this.game.loop.actualFps.toFixed(0)}\n${line(0)}\n${line(1)}`,
      );
    }
  }
}
