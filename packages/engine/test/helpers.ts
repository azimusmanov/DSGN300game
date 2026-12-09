import { createMatch, step } from '../src/step';
import type { InputFrame, MatchState } from '../src/types';
import { NEUTRAL_INPUT } from '../src/types';

export const inp = (partial: Partial<InputFrame> = {}): InputFrame => ({
  ...NEUTRAL_INPUT,
  ...partial,
});
export const NONE = inp();

/** Run `ticks` steps with the same inputs each tick. */
export function run(
  state: MatchState,
  ticks: number,
  p1: InputFrame = NONE,
  p2: InputFrame = NONE,
): MatchState {
  let s = state;
  for (let i = 0; i < ticks; i++) s = step(s, [p1, p2]);
  return s;
}

/** A match with P2 parked far right so it doesn't interfere, and P1 placed at (x, y). */
export function soloMatch(x = 240, y?: number): MatchState {
  const s = createMatch({ p1: 'standard', p2: 'pioneer', skipIntro: true });
  s.fighters[0].x = x;
  if (y !== undefined) s.fighters[0].y = y;
  s.fighters[1].x = s.stage.width - 30;
  return s;
}

/** Run until P1 is grounded again (or give up after maxTicks). */
export function runUntilGrounded(state: MatchState, maxTicks = 300): MatchState {
  let s = state;
  for (let i = 0; i < maxTicks; i++) {
    s = step(s, [NONE, NONE]);
    if (s.fighters[0].grounded) return s;
  }
  return s;
}
