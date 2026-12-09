import type { FighterState, InputFrame, MatchState, Slot } from '@three-lives/engine';
import { getMove, NEUTRAL_INPUT } from '@three-lives/engine';

/**
 * The CPU opponent. No machine learning: a small state machine that looks at
 * the match (like a human looking at the screen) and picks an intent every
 * few ticks: approach, retreat, attack, block, jump, or wait.
 *
 * It outputs plain InputFrames, exactly like the keyboard, so the engine
 * can't tell it apart from a person. Randomness here is fine (Math.random):
 * the bot is an input source, not part of the deterministic simulation.
 */

export type BotDifficulty = 'easy' | 'normal';

interface BotProfile {
  /** Ticks between decisions (how slow it "sees" things). */
  reactionTicks: number;
  /** Chance to block when the player starts an attack nearby. */
  blockChance: number;
  /** Chance to attack when in range. */
  attackChance: number;
  /** Chance to just stand around instead of doing something useful. */
  idleChance: number;
  /** Chance to back off after attacking. */
  retreatChance: number;
  /** Chance to jump in when approaching. */
  jumpInChance: number;
}

const PROFILES: Record<BotDifficulty, BotProfile> = {
  easy: {
    reactionTicks: 24,
    blockChance: 0.15,
    attackChance: 0.45,
    idleChance: 0.3,
    retreatChance: 0.35,
    jumpInChance: 0.05,
  },
  normal: {
    reactionTicks: 9,
    blockChance: 0.55,
    attackChance: 0.85,
    idleChance: 0.06,
    retreatChance: 0.2,
    jumpInChance: 0.12,
  },
};

type Intent = 'idle' | 'approach' | 'retreat' | 'attack' | 'block' | 'jump' | 'drop';

const ATTACK_RANGE = 80; // px between feet where punch/kick connect (see base.json hitboxes)

export class BotInput {
  readonly difficulty: BotDifficulty;
  private profile: BotProfile;
  private intent: Intent = 'idle';
  private intentTicks = 0;
  private sinceDecision = 0;
  private attackButton: 'punch' | 'kick' | 'sweep' = 'punch';
  /** Already reacted to the opponent's current swing (react once, not every tick). */
  private reactedToSwing = false;

  constructor(
    private slot: Slot,
    difficulty: BotDifficulty,
  ) {
    this.difficulty = difficulty;
    this.profile = PROFILES[difficulty];
  }

  /** Call once per engine tick with the current state. */
  read(state: MatchState): InputFrame {
    if (state.phase !== 'fight') {
      this.intent = 'idle';
      return { ...NEUTRAL_INPUT };
    }
    const me = state.fighters[this.slot];
    const opp = state.fighters[this.slot === 0 ? 1 : 0];

    this.sinceDecision++;
    this.intentTicks++;
    const threatened = this.opponentIsSwinging(opp) && Math.abs(opp.x - me.x) < ATTACK_RANGE + 30;
    // Re-think on a timer, or right away (on Normal) when the player starts swinging.
    const urgent = threatened && !this.reactedToSwing && this.difficulty === 'normal';
    if (urgent) this.reactedToSwing = true;
    if (!this.opponentIsSwinging(opp)) this.reactedToSwing = false;
    if (this.sinceDecision >= this.profile.reactionTicks + jitter(4) || urgent) {
      this.decide(me, opp, threatened);
      this.sinceDecision = 0;
    }
    return this.act(me, opp);
  }

  private opponentIsSwinging(opp: FighterState): boolean {
    if (opp.state !== 'attack') return false;
    const move = getMove(opp.characterId, opp.move);
    return !!move && opp.stateFrame < move.startup + move.active;
  }

  private decide(me: FighterState, opp: FighterState, threatened: boolean): void {
    const p = this.profile;
    const dx = opp.x - me.x;
    const adx = Math.abs(dx);
    const dy = opp.y - me.y; // negative: opponent is above me
    const r = Math.random();

    const set = (intent: Intent) => {
      this.intent = intent;
      this.intentTicks = 0;
    };

    if (threatened && me.grounded && r < p.blockChance) return set('block');
    if (Math.random() < p.idleChance) return set('idle');

    if (adx < ATTACK_RANGE && Math.abs(dy) < 50) {
      if (this.intent === 'attack' && Math.random() < p.retreatChance) return set('retreat');
      if (Math.random() < p.attackChance) {
        const pick = Math.random();
        this.attackButton = pick < 0.55 ? 'punch' : pick < 0.85 ? 'kick' : 'sweep';
        return set('attack');
      }
      return set(Math.random() < 0.5 ? 'block' : 'idle');
    }

    // Opponent is below me (I'm on a platform): drop through to reach them.
    if (dy > 60 && me.grounded) return set('drop');
    // Opponent is up on a platform: go after them.
    if (dy < -60 && adx < 160) return set('jump');
    if (adx > ATTACK_RANGE && Math.random() < p.jumpInChance) return set('jump');
    return set('approach');
  }

  private act(me: FighterState, opp: FighterState): InputFrame {
    const out = { ...NEUTRAL_INPUT };
    const toward = opp.x >= me.x ? 'right' : 'left';
    const away = toward === 'right' ? 'left' : 'right';
    const t = this.intentTicks;

    switch (this.intent) {
      case 'approach':
        out[toward] = true;
        break;
      case 'retreat':
        out[away] = true;
        if (t > 20) this.intent = 'idle';
        break;
      case 'block':
        out.down = true;
        if (t > 24) this.intent = 'idle';
        break;
      case 'attack':
        // Buttons fire on press, so tap once and let the move play out.
        if (t === 0) {
          if (this.attackButton === 'sweep') {
            out.down = true;
            out.kick = true;
          } else {
            out[this.attackButton] = true;
          }
        }
        // Normal follows up: these presses only chain if the previous hit connected.
        if (this.difficulty === 'normal' && (t === 8 || t === 16)) {
          out[t === 8 ? 'punch' : 'kick'] = true;
        }
        if (t > 26) this.intent = 'idle';
        break;
      case 'jump':
        out[toward] = true;
        // Tap jump, then tap again near the peak for a double jump.
        if (t === 0 || t === 14) out.up = true;
        if (t > 40) this.intent = 'approach';
        break;
      case 'drop':
        // Down + jump on a platform drops through it.
        if (t === 0) {
          out.down = true;
          out.up = true;
        }
        if (t > 12) this.intent = 'approach';
        break;
      case 'idle':
      default:
        break;
    }
    return out;
  }
}

function jitter(n: number): number {
  return Math.floor(Math.random() * (n * 2 + 1)) - n;
}
