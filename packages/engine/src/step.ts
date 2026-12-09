import { resolveHits } from './combat';
import { separateFighters } from './collision';
import { createFighter, sanitizeInput, updateFacing, updateFighter } from './fighter';
import { updateMatchFlow } from './match';
import type { FighterState, InputFrame, MatchRules, MatchState, StageDef } from './types';
import rulesData from './data/rules.json';
import stageData from './data/stage.json';

export const TICK_RATE = 60;
export const TICK_MS = 1000 / TICK_RATE;

export const DEFAULT_STAGE: StageDef = Object.freeze({
  id: stageData.id,
  width: stageData.width,
  height: stageData.height,
  groundY: stageData.groundY,
  spawnX: [stageData.spawnX[0] ?? 240, stageData.spawnX[1] ?? 720],
  platforms: stageData.platforms.map((p) => ({ x: p.x, y: p.y, w: p.w })),
}) as StageDef;

export const DEFAULT_RULES: MatchRules = Object.freeze({
  roundsToWin: rulesData.roundsToWin,
  maxRounds: rulesData.maxRounds,
  roundSeconds: rulesData.roundSeconds,
  introTicks: rulesData.introTicks,
  roundEndTicks: rulesData.roundEndTicks,
});

export interface CreateMatchOptions {
  p1: string;
  p2: string;
  stage?: StageDef;
  rules?: Partial<MatchRules>;
  seed?: number;
  /** Start in the 'fight' phase (tests and sandboxes). */
  skipIntro?: boolean;
}

export function createMatch(opts: CreateMatchOptions): MatchState {
  const stage = opts.stage ?? DEFAULT_STAGE;
  const rules = { ...DEFAULT_RULES, ...opts.rules };
  return {
    tick: 0,
    rngState: (opts.seed ?? 0x5eed) >>> 0,
    stage,
    rules,
    fighters: [createFighter(0, opts.p1, stage), createFighter(1, opts.p2, stage)],
    phase: opts.skipIntro ? 'fight' : 'intro',
    phaseTimer: 0,
    round: 1,
    wins: [0, 0],
    timer: rules.roundSeconds * 60,
    roundWinner: null,
    matchWinner: null,
    hitstop: 0,
    events: [{ type: 'roundStart', round: 1 }],
  };
}

function cloneFighter(f: FighterState): FighterState {
  return { ...f, prevInput: { ...f.prevInput } };
}

/**
 * THE simulation function. Pure: returns a new MatchState and never mutates
 * the one passed in. Same state + same inputs => same result, on any machine.
 * The stage and rules are read-only and shared between states.
 *
 * Per tick: hit-pause check → facing → each fighter (input + physics) →
 * pushboxes → hits → round/match flow.
 */
export function step(state: MatchState, inputs: readonly [InputFrame, InputFrame]): MatchState {
  const next: MatchState = {
    ...state,
    tick: state.tick + 1,
    wins: [state.wins[0], state.wins[1]],
    fighters: [cloneFighter(state.fighters[0]), cloneFighter(state.fighters[1])],
    events: [],
  };

  // Hit-pause: everything freezes. Inputs aren't consumed, so a button pressed
  // during the freeze still counts as a fresh press right after it (a free buffer).
  if (next.hitstop > 0) {
    next.hitstop--;
    return next;
  }

  const [a, b] = next.fighters;
  const inA = sanitizeInput(inputs?.[0]);
  const inB = sanitizeInput(inputs?.[1]);
  const canAct = next.phase === 'fight';

  // Facing uses positions from the start of the tick so P1 and P2 are treated identically.
  updateFacing(a, state.fighters[1].x);
  updateFacing(b, state.fighters[0].x);

  updateFighter(a, inA, next.stage, canAct);
  updateFighter(b, inB, next.stage, canAct);

  separateFighters(a, b, next.stage);

  if (next.phase === 'fight') resolveHits(next);
  updateMatchFlow(next);

  return next;
}
