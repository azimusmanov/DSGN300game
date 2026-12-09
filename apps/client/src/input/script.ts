import type { FighterState, InputFrame, MatchState, Slot } from '@three-lives/engine';
import { getMove, NEUTRAL_INPUT } from '@three-lives/engine';

/**
 * Dev-mode showcase: a pre-programmed fight that walks through every move so
 * you can check sprites, animations, and hit effects. One fighter (the actor)
 * performs a script against the other (the dummy), then they swap roles.
 *
 * Like the keyboard and the bot, this only produces InputFrames; the engine
 * plays it exactly like a real fight.
 */

type Who = { actor: FighterState; dummy: FighterState; state: MatchState };

interface Step {
  /** Caption shown on screen from this step on. */
  label?: string;
  /** How long to hold this step's inputs (upper bound when `until` is set). */
  ticks: number;
  /** Actor input. `toward`/`away` are resolved relative to the dummy. */
  actor?: Partial<InputFrame> & { toward?: boolean; away?: boolean };
  dummy?: Partial<InputFrame>;
  /** End the step early once this is true... */
  until?: (w: Who) => boolean;
  /** ...but not before this many ticks (so a just-pressed attack has time to land). */
  min?: number;
}

const close = ({ actor, dummy }: Who) => Math.abs(actor.x - dummy.x) < 62;
const canChain = ({ actor }: Who) => {
  const m = getMove(actor.characterId, actor.move);
  return (
    actor.state === 'attack' && actor.moveHit && !!m && actor.stateFrame >= m.startup + m.active
  );
};
/** The dummy is back on its feet AND hittable again (get-up invulnerability over). */
const recovered = ({ dummy }: Who) =>
  (dummy.state === 'idle' || dummy.state === 'walk' || dummy.state === 'block') &&
  dummy.invuln <= 0;

const tap = (input: Partial<InputFrame>, label?: string): Step => ({
  label,
  ticks: 1,
  actor: input,
});
const wait = (ticks: number, until?: Step['until'], min = 0): Step => ({ ticks, until, min });
const approach: Step = { ticks: 150, actor: { toward: true }, until: close };

const SCRIPT: Step[] = [
  { label: 'IDLE', ticks: 50 },
  { label: 'WALK', ticks: 30, actor: { toward: true } },
  { ticks: 30, actor: { away: true } },
  tap({ up: true }, 'JUMP'),
  wait(60),
  tap({ up: true }, 'DOUBLE JUMP'),
  wait(14),
  tap({ up: true }),
  wait(80),
  { label: 'BLOCK (hold ↓)', ticks: 45, actor: { down: true } },
  { ...approach, label: 'APPROACH' },
  tap({ punch: true }, 'PUNCH'),
  wait(40, recovered, 20),
  wait(10),
  approach,
  tap({ kick: true }, 'KICK'),
  wait(50, recovered, 25),
  wait(10),
  approach,
  { label: 'BLOCKED KICK (chip damage)', ticks: 6, dummy: { down: true } },
  { ticks: 1, actor: { kick: true }, dummy: { down: true } },
  { ticks: 40, dummy: { down: true } },
  wait(10),
  approach,
  tap({ down: true, kick: true }, 'SWEEP → KNOCKDOWN → GETUP'),
  wait(160, recovered, 30),
  wait(30),
  approach,
  tap({ punch: true }, '3-HIT COMBO (punch, punch, kick)'),
  wait(30, canChain),
  tap({ punch: true }),
  wait(30, canChain),
  tap({ kick: true }),
  wait(170, recovered, 30),
  wait(30),
  { label: 'BACK OFF', ticks: 40, actor: { away: true } },
  wait(30),
];

export class ShowcaseDirector {
  private actor: Slot = 0;
  private stepIdx = 0;
  private stepTicks = 0;
  /** Current caption for the on-screen label. */
  caption = '';
  /** Set when a new round starts; the scene resets positions and clears it. */
  wantsReset = true;

  read(state: MatchState): [InputFrame, InputFrame] {
    const actor = state.fighters[this.actor];
    const dummy = state.fighters[this.actor === 0 ? 1 : 0];
    const who: Who = { actor, dummy, state };
    let step = SCRIPT[this.stepIdx];

    // Advance when the step's time is up or its condition is met.
    if (
      this.stepTicks >= step.ticks ||
      (step.until && this.stepTicks >= Math.max(1, step.min ?? 0) && step.until(who))
    ) {
      this.stepIdx++;
      this.stepTicks = 0;
      if (this.stepIdx >= SCRIPT.length) {
        this.stepIdx = 0;
        this.actor = this.actor === 0 ? 1 : 0;
        this.wantsReset = true;
      }
      step = SCRIPT[this.stepIdx];
    }
    // A 1-tick button tap during hit-pause would be swallowed: wait it out.
    const isTap = step.ticks === 1;
    if (isTap && state.hitstop > 0) return [{ ...NEUTRAL_INPUT }, { ...NEUTRAL_INPUT }];

    if (step.label && this.stepTicks === 0) {
      this.caption = `P${this.actor + 1} · ${step.label}`;
    }
    this.stepTicks++;

    const a = { ...NEUTRAL_INPUT };
    const { toward, away, ...buttons } = step.actor ?? {};
    Object.assign(a, buttons);
    const towardRight = dummy.x >= actor.x;
    if (toward) a[towardRight ? 'right' : 'left'] = true;
    if (away) a[towardRight ? 'left' : 'right'] = true;
    const d = { ...NEUTRAL_INPUT, ...(step.dummy ?? {}) };

    return this.actor === 0 ? [a, d] : [d, a];
  }
}
