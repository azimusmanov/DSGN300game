import { separateFighters } from './collision';
import { createFighter, sanitizeInput, updateFacing, updateFighterMovement } from './fighter';
import type { FighterState, InputFrame, MatchState, StageDef } from './types';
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

export interface CreateMatchOptions {
  p1: string;
  p2: string;
  stage?: StageDef;
  seed?: number;
}

export function createMatch(opts: CreateMatchOptions): MatchState {
  const stage = opts.stage ?? DEFAULT_STAGE;
  return {
    tick: 0,
    rngState: (opts.seed ?? 0x5eed) >>> 0,
    stage,
    fighters: [createFighter(0, opts.p1, stage), createFighter(1, opts.p2, stage)],
  };
}

function cloneFighter(f: FighterState): FighterState {
  return { ...f, prevInput: { ...f.prevInput } };
}

/**
 * THE simulation function. Pure: returns a new MatchState and never mutates
 * the one passed in. Same state + same inputs => same result, on any machine.
 * The stage is treated as read-only and shared between states.
 */
export function step(state: MatchState, inputs: readonly [InputFrame, InputFrame]): MatchState {
  const next: MatchState = {
    ...state,
    tick: state.tick + 1,
    fighters: [cloneFighter(state.fighters[0]), cloneFighter(state.fighters[1])],
  };
  const [a, b] = next.fighters;
  const inA = sanitizeInput(inputs?.[0]);
  const inB = sanitizeInput(inputs?.[1]);

  // Facing uses positions from the start of the tick so P1 and P2 are treated identically.
  updateFacing(a, state.fighters[1].x);
  updateFacing(b, state.fighters[0].x);

  updateFighterMovement(a, inA, next.stage);
  updateFighterMovement(b, inB, next.stage);

  separateFighters(a, b, next.stage);

  return next;
}
