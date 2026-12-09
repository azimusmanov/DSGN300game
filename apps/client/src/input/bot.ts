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
  /** Chance to use a special when one is ready and the range suits it. */
  specialChance: number;
  /** Minimum ticks between the bot's own specials (on top of each move's cooldown). */
  specialGapTicks: number;
}

/** No specials in the first ~2.5 s of a round, so the player gets to move first. */
const SPECIAL_ROUND_GRACE = 150;

const PROFILES: Record<BotDifficulty, BotProfile> = {
  easy: {
    reactionTicks: 24,
    blockChance: 0.15,
    attackChance: 0.45,
    idleChance: 0.3,
    retreatChance: 0.35,
    jumpInChance: 0.05,
    specialChance: 0.12,
    specialGapTicks: 360,
  },
  normal: {
    reactionTicks: 9,
    blockChance: 0.55,
    attackChance: 0.85,
    idleChance: 0.06,
    retreatChance: 0.2,
    jumpInChance: 0.12,
    specialChance: 0.3,
    specialGapTicks: 240,
  },
};

type Intent =
  'idle' | 'approach' | 'retreat' | 'attack' | 'block' | 'jump' | 'drop' | 'special' | 'fetch';

/** px between feet where punch/kick connect (base.json hitboxes × the 1.45 fighter scale). */
const ATTACK_RANGE = 112;

export class BotInput {
  readonly difficulty: BotDifficulty;
  private profile: BotProfile;
  private intent: Intent = 'idle';
  private intentTicks = 0;
  private sinceDecision = 0;
  private attackButton: 'punch' | 'kick' | 'sweep' = 'punch';
  /** Which special the 'special' intent fires (0 = special1, 1 = special2 via down+special). */
  private specialSlot: 0 | 1 = 0;
  /** state.tick of the bot's last special (for specialGapTicks). */
  private lastSpecialTick = -100000;
  /** x of the power-up the bot is walking to ('fetch'). */
  private fetchX = 0;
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
      this.decide(me, opp, threatened, state);
      this.sinceDecision = 0;
    }
    return this.act(me, opp);
  }

  private opponentIsSwinging(opp: FighterState): boolean {
    if (opp.state !== 'attack') return false;
    const move = getMove(opp.characterId, opp.move);
    return !!move && opp.stateFrame < move.startup + move.active;
  }

  /**
   * A special that suits the situation and is off cooldown, or null.
   * Projectiles from range, area strikes at mid range, the forcefield against
   * an incoming projectile or up close.
   */
  private pickSpecial(state: MatchState, me: FighterState, opp: FighterState): 0 | 1 | null {
    if (!me.grounded) return null;
    if (state.phaseTimer < SPECIAL_ROUND_GRACE) return null;
    if (state.tick - this.lastSpecialTick < this.profile.specialGapTicks) return null;
    const adx = Math.abs(opp.x - me.x);
    const level = Math.abs(opp.y - me.y) < 50;
    const incoming = (state.projectiles ?? []).some(
      (pr) =>
        pr.owner !== this.slot &&
        pr.kind === 'projectile' &&
        Math.abs(pr.x - me.x) < 220 &&
        Math.sign(me.x - pr.x) === Math.sign(pr.vx),
    );
    for (const idx of [0, 1] as const) {
      const move = getMove(me.characterId, idx === 0 ? 'special1' : 'special2');
      if (!move || (me.cooldowns?.[idx] ?? 0) > 0) continue;
      const sp = move.spawn;
      if (move.destroysProjectiles && (incoming || (adx < 135 && level))) return idx;
      if (sp?.kind === 'projectile' && level && adx > 180 && adx < (sp.range ?? 400) + 40)
        return idx;
      if (sp?.kind === 'area' && adx > 110 && adx < 520) return idx;
    }
    return null;
  }

  private decide(
    me: FighterState,
    opp: FighterState,
    threatened: boolean,
    state: MatchState,
  ): void {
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

    // Grab a power-up that's on my level and closer to me than to the opponent.
    const item = (state.pickups ?? []).find(
      (pu) =>
        pu.grounded &&
        Math.abs(pu.y - me.y) < 60 &&
        Math.abs(pu.x - me.x) < Math.abs(pu.x - opp.x) &&
        Math.abs(pu.x - me.x) < 320,
    );
    if (item && Math.random() < (this.difficulty === 'normal' ? 0.7 : 0.35)) {
      this.fetchX = item.x;
      return set('fetch');
    }

    const sp = this.pickSpecial(state, me, opp);
    if (sp !== null && Math.random() < p.specialChance) {
      this.specialSlot = sp;
      this.lastSpecialTick = state.tick;
      return set('special');
    }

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
      case 'fetch':
        if (Math.abs(this.fetchX - me.x) > 6) out[this.fetchX > me.x ? 'right' : 'left'] = true;
        if (t > 50) this.intent = 'idle';
        break;
      case 'special':
        if (t === 0) {
          out.special1 = true;
          if (this.specialSlot === 1) out.down = true;
        }
        if (t > 30) this.intent = 'idle';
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
