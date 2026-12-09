import Phaser from 'phaser';
import type { MatchState, Slot } from '@three-lives/engine';
import { getMove } from '@three-lives/engine';
import { GAME_WIDTH } from '../config';
import { lookFor } from './characterLook';
import { addText } from './text';

const BAR_W = 360;
const BAR_H = 22;
const BAR_Y = 34;
const MARGIN = 36;
const DEPTH = 50;

interface Bar {
  frame: Phaser.GameObjects.Rectangle;
  trail: Phaser.GameObjects.Rectangle;
  fill: Phaser.GameObjects.Rectangle;
  pips: Phaser.GameObjects.Arc[];
  shownTrail: number;
  /** One cooldown meter per special the character has (special1, special2). */
  specials: {
    idx: 0 | 1;
    max: number;
    w: number;
    fill: Phaser.GameObjects.Rectangle;
    label: Phaser.GameObjects.Text;
  }[];
}

const SPECIAL_W = 120;
const SPECIAL_H = 7;

/**
 * HP bars (with the Odyssey-plan gauge names as flavor), round timer, round
 * pips, and announcer calls ("ROUND 1", "FIGHT!", "K.O."). Reads state only.
 */
export class Hud {
  private bars: Bar[] = [];
  private timer: Phaser.GameObjects.Text;
  private announcer: Phaser.GameObjects.Text;
  private announced = '';

  constructor(
    private scene: Phaser.Scene,
    state: MatchState,
    names: [string, string],
  ) {
    ([0, 1] as Slot[]).forEach((slot) => {
      const f = state.fighters[slot];
      const look = lookFor(f.characterId);
      const left = slot === 0;
      const x = left ? MARGIN : GAME_WIDTH - MARGIN - BAR_W;
      const origin = left ? 0 : 1;
      const anchorX = left ? x : x + BAR_W;

      const frame = scene.add
        .rectangle(x - 3, BAR_Y - 3, BAR_W + 6, BAR_H + 6, 0x0a0614, 0.9)
        .setOrigin(0)
        .setStrokeStyle(2, 0xffffff)
        .setDepth(DEPTH);
      const trail = scene.add
        .rectangle(anchorX, BAR_Y, BAR_W, BAR_H, 0xff8a00, 0.9)
        .setOrigin(origin, 0)
        .setDepth(DEPTH);
      const fill = scene.add
        .rectangle(
          anchorX,
          BAR_Y,
          BAR_W,
          BAR_H,
          Phaser.Display.Color.HexStringToColor(look.css).color,
        )
        .setOrigin(origin, 0)
        .setDepth(DEPTH);

      addText(scene, anchorX, BAR_Y - 6, `${names[slot]} · ${look.name}`, {
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 4,
      })
        .setOrigin(origin, 1)
        .setDepth(DEPTH);
      addText(scene, left ? x + 6 : x + BAR_W - 6, BAR_Y + BAR_H / 2, look.gauge, {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#000000',
      })
        .setOrigin(origin, 0.5)
        .setAlpha(0.55)
        .setDepth(DEPTH + 1);

      const pips: Phaser.GameObjects.Arc[] = [];
      for (let i = 0; i < state.rules.roundsToWin; i++) {
        const px = left ? x + 8 + i * 20 : x + BAR_W - 8 - i * 20;
        pips.push(
          scene.add
            .circle(px, BAR_Y + BAR_H + 14, 6, 0x000000, 0.6)
            .setStrokeStyle(2, 0xffd23f)
            .setDepth(DEPTH),
        );
      }
      // Special cooldown meters: fill up while recharging, green + "READY" when usable.
      const specials: Bar['specials'] = [];
      (['special1', 'special2'] as const).forEach((id, k) => {
        const move = getMove(f.characterId, id);
        if (!move) return;
        const idx = k as 0 | 1;
        const sy = BAR_Y + BAR_H + 9 + k * 15;
        const sx = left ? x + 60 : x + BAR_W - 60 - SPECIAL_W;
        scene.add
          .rectangle(sx - 1, sy - 1, SPECIAL_W + 2, SPECIAL_H + 2, 0x0a0614, 0.9)
          .setOrigin(0, 0)
          .setDepth(DEPTH);
        const sfill = scene.add
          .rectangle(left ? sx : sx + SPECIAL_W, sy, SPECIAL_W, SPECIAL_H, 0x39ff88)
          .setOrigin(left ? 0 : 1, 0)
          .setDepth(DEPTH + 1);
        // Key hints only for the human side (slot 0); H/L both work, ↓ picks the alt.
        const key = !left ? '' : id === 'special1' ? ' [H]' : ' [↓+H]';
        const label = addText(
          scene,
          left ? sx + SPECIAL_W + 6 : sx - 6,
          sy + SPECIAL_H / 2,
          `${(move.name ?? id).toUpperCase()}${key}`,
          { fontSize: '10px', color: '#ffffff', stroke: '#000000', strokeThickness: 3 },
        )
          .setOrigin(left ? 0 : 1, 0.5)
          .setDepth(DEPTH + 1);
        specials.push({ idx, max: move.cooldown ?? 1, w: SPECIAL_W, fill: sfill, label });
      });
      this.bars.push({ frame, trail, fill, pips, shownTrail: 1, specials });
    });

    this.timer = addText(scene, GAME_WIDTH / 2, BAR_Y + BAR_H / 2, '99', {
      fontSize: '40px',
      fontStyle: 'bold',
      color: '#ffd23f',
      stroke: '#000000',
      strokeThickness: 6,
    })
      .setOrigin(0.5)
      .setDepth(DEPTH);

    this.announcer = addText(scene, GAME_WIDTH / 2, 220, '', {
      fontSize: '72px',
      fontStyle: 'bold',
      color: '#ffd23f',
      stroke: '#d7263d',
      strokeThickness: 10,
      align: 'center',
    })
      .setOrigin(0.5)
      .setDepth(DEPTH + 5);
  }

  update(state: MatchState, names: [string, string]): void {
    state.fighters.forEach((f, i) => {
      const bar = this.bars[i];
      const pct = Phaser.Math.Clamp(f.hp / f.maxHp, 0, 1);
      bar.fill.setSize(BAR_W * pct, BAR_H);
      // The white "damage trail" slides down to the real HP for a readable hit.
      bar.shownTrail = Math.max(pct, bar.shownTrail - 0.006);
      bar.trail.setSize(BAR_W * bar.shownTrail, BAR_H);
      bar.fill.setAlpha(pct < 0.25 && Math.floor(state.tick / 8) % 2 === 0 ? 0.6 : 1);
      for (const sp of bar.specials) {
        const cd = f.cooldowns?.[sp.idx] ?? 0;
        const ready = cd <= 0;
        sp.fill.setSize(sp.w * Phaser.Math.Clamp(1 - cd / sp.max, 0, 1), SPECIAL_H);
        sp.fill.setFillStyle(ready ? 0x39ff88 : 0x5a6a80);
        sp.label.setAlpha(ready ? 1 : 0.55);
      }
      bar.pips.forEach((p, k) =>
        p.setFillStyle(k < state.wins[i] ? 0xffd23f : 0x000000, k < state.wins[i] ? 1 : 0.6),
      );
    });

    const secs = Math.ceil(state.timer / 60);
    this.timer.setText(String(secs).padStart(2, '0'));
    this.timer.setColor(secs <= 10 && state.phase === 'fight' ? '#ff4f4f' : '#ffd23f');

    this.setAnnouncer(this.announcerText(state, names));
  }

  private announcerText(s: MatchState, names: [string, string]): string {
    switch (s.phase) {
      case 'intro': {
        const final =
          s.wins[0] === s.rules.roundsToWin - 1 && s.wins[1] === s.rules.roundsToWin - 1;
        return s.phaseTimer < s.rules.introTicks - 40
          ? final
            ? 'FINAL ROUND'
            : `ROUND ${s.round}`
          : 'FIGHT!';
      }
      case 'fight':
        return s.phaseTimer < 30 ? 'FIGHT!' : '';
      case 'roundEnd': {
        const ko = s.fighters.some((f) => f.hp <= 0);
        if (s.phaseTimer < 70) return ko ? 'K.O.' : 'TIME!';
        const w = s.roundWinner;
        if (w === 'draw' || w === null) return 'DRAW';
        return `${names[w]} WINS`;
      }
      default:
        return '';
    }
  }

  private setAnnouncer(text: string): void {
    if (text === this.announced) return;
    this.announced = text;
    this.announcer.setText(text);
    if (!text) return;
    this.announcer.setScale(1.8).setAlpha(0);
    this.scene.tweens.add({
      targets: this.announcer,
      scale: 1,
      alpha: 1,
      duration: 220,
      ease: 'Back.easeOut',
    });
  }
}
