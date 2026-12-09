import Phaser from 'phaser';
import type { MatchState, Slot } from '@three-lives/engine';
import { getMove } from '@three-lives/engine';
import { GAME_WIDTH } from '../config';
import { lookFor } from './characterLook';
import { addText, addTitle, applyGradient, GRADIENTS } from './text';

/** MK11-style layout: long thin bars from the screen edges to a round timer medallion. */
const BAR_W = 400;
const BAR_H = 14;
const BAR_Y = 20;
const MARGIN = 26;
const DEPTH = 50;
const GOLD = 0xe8c75a;
const GOLD_DARK = 0x8a6a1e;
/** Every life's health bar is the same arcade red (the damage trail is pale gold). */
const HP_RED = 0xe8213b;
const MEDAL_R = 27;

interface Bar {
  frame: Phaser.GameObjects.Graphics;
  hpText: Phaser.GameObjects.Text;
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
    /** Which slot the human at this screen controls (null: CPU vs CPU / showcase). */
    private localSlot: 0 | 1 | null = null,
  ) {
    ([0, 1] as Slot[]).forEach((slot) => {
      const f = state.fighters[slot];
      const look = lookFor(f.characterId);
      const left = slot === 0;
      const x = left ? MARGIN : GAME_WIDTH - MARGIN - BAR_W;
      const origin = left ? 0 : 1;
      const anchorX = left ? x : x + BAR_W;

      // Frame: dark trapezoid with a gold outline, angled toward the timer medallion,
      // a heavy gold end cap on the outer edge (MK11 style).
      const frame = scene.add.graphics().setDepth(DEPTH);
      const dir = left ? 1 : -1;
      const outer = left ? x : x + BAR_W;
      const inner = left ? x + BAR_W : x;
      const pts = [
        { x: outer - dir * 4, y: BAR_Y - 4 },
        { x: inner + dir * 6, y: BAR_Y - 4 },
        { x: inner + dir * 18, y: BAR_Y + BAR_H + 4 },
        { x: outer - dir * 4, y: BAR_Y + BAR_H + 4 },
      ];
      frame.fillStyle(0x07040c, 0.85).fillPoints(pts, true);
      frame.lineStyle(2, GOLD, 1).strokePoints(pts, true);
      // Thin gold underline with a notch, and the outer end cap.
      frame
        .lineStyle(1, GOLD_DARK, 1)
        .lineBetween(outer, BAR_Y + BAR_H + 8, inner - dir * 70, BAR_Y + BAR_H + 8);
      frame.fillStyle(GOLD, 1).fillRect(left ? outer - 10 : outer + 6, BAR_Y - 7, 4, BAR_H + 14);
      frame.fillStyle(GOLD_DARK, 1).fillRect(left ? outer - 6 : outer + 4, BAR_Y - 2, 2, BAR_H + 4);
      const trail = scene.add
        .rectangle(anchorX, BAR_Y, BAR_W, BAR_H, 0xffe08a, 0.95)
        .setOrigin(origin, 0)
        .setDepth(DEPTH);
      const fill = scene.add
        .rectangle(anchorX, BAR_Y, BAR_W, BAR_H, HP_RED)
        .setOrigin(origin, 0)
        .setDepth(DEPTH);
      // Shine along the top of the bar.
      scene.add
        .rectangle(x, BAR_Y + 1, BAR_W, 3, 0xffffff, 0.18)
        .setOrigin(0, 0)
        .setDepth(DEPTH + 1);

      // Name (white) with the life under it (gold small caps), at the outer end.
      addText(scene, left ? x + 2 : x + BAR_W - 2, BAR_Y + BAR_H + 11, names[slot], {
        fontSize: '15px',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 4,
      })
        .setOrigin(origin, 0)
        .setDepth(DEPTH);
      addText(scene, left ? x + 2 : x + BAR_W - 2, BAR_Y + BAR_H + 28, look.name, {
        fontSize: '11px',
        color: '#e8c75a',
        stroke: '#000000',
        strokeThickness: 3,
      })
        .setOrigin(origin, 0)
        .setDepth(DEPTH);
      // HP readout inside the bar, at the inner end (like "725 / 1000").
      const hpText = addText(scene, left ? x + BAR_W - 6 : x + 6, BAR_Y + BAR_H / 2, '', {
        fontSize: '10px',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 3,
      })
        .setOrigin(left ? 1 : 0, 0.5)
        .setDepth(DEPTH + 2);

      // Round wins: small gold dots above the bar, next to the medallion.
      const pips: Phaser.GameObjects.Arc[] = [];
      for (let i = 0; i < state.rules.roundsToWin; i++) {
        const px = left ? x + BAR_W - 8 - i * 14 : x + 8 + i * 14;
        pips.push(
          scene.add
            .circle(px, BAR_Y - 10, 4, 0x000000, 0.6)
            .setStrokeStyle(1.5, GOLD)
            .setDepth(DEPTH),
        );
      }
      // Special cooldown meters: fill up while recharging, green + "READY" when usable.
      const specials: Bar['specials'] = [];
      (['special1', 'special2'] as const).forEach((id, k) => {
        const move = getMove(f.characterId, id);
        if (!move) return;
        const idx = k as 0 | 1;
        const sy = BAR_Y + BAR_H + 15 + k * 14;
        const sx = left ? x + 150 : x + BAR_W - 150 - SPECIAL_W;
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
      this.bars.push({ frame, hpText, trail, fill, pips, shownTrail: 1, specials });
    });

    // Round timer medallion between the bars.
    const medal = scene.add.graphics().setDepth(DEPTH);
    const mx = GAME_WIDTH / 2;
    const my = BAR_Y + BAR_H / 2 + 4;
    medal.fillStyle(0x07040c, 0.95).fillCircle(mx, my, MEDAL_R);
    medal.lineStyle(3, GOLD, 1).strokeCircle(mx, my, MEDAL_R);
    medal.lineStyle(1, GOLD_DARK, 1).strokeCircle(mx, my, MEDAL_R - 5);
    this.timer = addText(scene, mx, my + 1, '99', {
      fontSize: '26px',
      fontStyle: 'bold',
      color: '#ffd23f',
      stroke: '#000000',
      strokeThickness: 6,
    })
      .setOrigin(0.5)
      .setDepth(DEPTH);

    this.announcer = addTitle(scene, GAME_WIDTH / 2, 220, '', 64, GRADIENTS.fire, {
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
      bar.hpText.setText(`${Math.max(0, Math.round(f.hp))} / ${f.maxHp}`);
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
        p.setFillStyle(k < state.wins[i] ? GOLD : 0x000000, k < state.wins[i] ? 1 : 0.6),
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
        // A human playing (vs CPU or online): YOU WIN / YOU LOSE from their side.
        if (this.localSlot !== null) return w === this.localSlot ? 'YOU WIN' : 'YOU LOSE';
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
    applyGradient(this.announcer, GRADIENTS.fire);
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
