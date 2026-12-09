import { resolveHits } from './combat';
import { separateFighters } from './collision';
import { createFighter, sanitizeInput, updateFacing, updateFighter } from './fighter';
import { updateMatchFlow } from './match';
import { spawnProjectiles, updateProjectiles } from './projectiles';
import { POWERUP_SPAWN, updatePickups } from './powerups';
import { DEFAULT_STAGE_ID, getStage } from './stages';
import type { FighterState, InputFrame, MatchRules, MatchState, StageDef } from './types';
import rulesData from './data/rules.json';

export const TICK_RATE = 60;
export const TICK_MS = 1000 / TICK_RATE;

export const DEFAULT_STAGE: StageDef = getStage(DEFAULT_STAGE_ID);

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
  /** Alternative to `stage`: look a stage up by id (unknown ids → default). */
  stageId?: string;
  rules?: Partial<MatchRules>;
  seed?: number;
  /** Start in the 'fight' phase (tests and sandboxes). */
  skipIntro?: boolean;
  /** Random power-up drops (default on). */
  powerups?: boolean;
  /** How often they drop: 'low' | 'normal' | 'high' (default normal). */
  powerupFrequency?: 'low' | 'normal' | 'high';
}

export function createMatch(opts: CreateMatchOptions): MatchState {
  const stage = opts.stage ?? (opts.stageId ? getStage(opts.stageId) : DEFAULT_STAGE);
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
    projectiles: [],
    nextProjectileId: 1,
    pickups: [],
    pickupRate: POWERUP_SPAWN.frequency[opts.powerupFrequency ?? 'normal'] ?? 1,
    pickupTimer:
      opts.powerups === false
        ? Number.MAX_SAFE_INTEGER
        : Math.round(
            POWERUP_SPAWN.firstDelay *
              (POWERUP_SPAWN.frequency[opts.powerupFrequency ?? 'normal'] ?? 1),
          ),
    events: [{ type: 'roundStart', round: 1 }],
  };
}

function cloneFighter(f: FighterState): FighterState {
  return { ...f, prevInput: { ...f.prevInput }, cooldowns: [f.cooldowns[0], f.cooldowns[1]] };
}

/**
 * THE simulation function. Pure: returns a new MatchState and never mutates
 * the one passed in. Same state + same inputs => same result, on any machine.
 * The stage and rules are read-only and shared between states.
 *
 * Per tick: hit-pause check → facing → each fighter (input + physics) →
 * pushboxes → specials spawn → hits → projectiles → round/match flow.
 */
export function step(state: MatchState, inputs: readonly [InputFrame, InputFrame]): MatchState {
  const next: MatchState = {
    ...state,
    tick: state.tick + 1,
    wins: [state.wins[0], state.wins[1]],
    fighters: [cloneFighter(state.fighters[0]), cloneFighter(state.fighters[1])],
    projectiles: (state.projectiles ?? []).map((p) => ({ ...p })),
    pickups: (state.pickups ?? []).map((p) => ({ ...p })),
    nextProjectileId: state.nextProjectileId ?? 1,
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

  const posA = { x: state.fighters[0].x, y: state.fighters[0].y };
  const posB = { x: state.fighters[1].x, y: state.fighters[1].y };
  updateFighter(a, inA, next.stage, canAct, posB);
  updateFighter(b, inB, next.stage, canAct, posA);

  separateFighters(a, b, next.stage);

  if (next.phase === 'fight') {
    spawnProjectiles(next);
    resolveHits(next);
    updateProjectiles(next);
    updatePickups(next);
  }
  updateMatchFlow(next);

  return next;
}
