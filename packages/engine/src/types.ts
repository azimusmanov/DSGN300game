/**
 * Shared engine types. Everything in MatchState is plain, serializable data
 * so the same state can be sent over the network or snapshotted in tests.
 */

/** One tick of input for one player. Keyboard, bot, and network all produce this. */
export interface InputFrame {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  punch: boolean;
  kick: boolean;
  special1: boolean;
  special2: boolean;
}

export const INPUT_KEYS = [
  'left',
  'right',
  'up',
  'down',
  'punch',
  'kick',
  'special1',
  'special2',
] as const satisfies readonly (keyof InputFrame)[];

export const NEUTRAL_INPUT: Readonly<InputFrame> = Object.freeze({
  left: false,
  right: false,
  up: false,
  down: false,
  punch: false,
  kick: false,
  special1: false,
  special2: false,
});

export type Facing = 1 | -1;

export type FighterStateName =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'fall'
  | 'crouch'
  | 'block'
  | 'attack'
  | 'hitstun'
  | 'knockdown'
  | 'getup'
  | 'ko'
  | 'victory';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A one-way platform: x = left edge, y = top surface, w = width. */
export interface PlatformDef {
  x: number;
  y: number;
  w: number;
}

export interface StageDef {
  id: string;
  width: number;
  height: number;
  groundY: number;
  spawnX: [number, number];
  platforms: PlatformDef[];
}

export interface MovementStats {
  walkSpeed: number;
  airSpeed: number;
  jumpVelocity: number;
  doubleJumpVelocity: number;
  gravity: number;
  maxFallSpeed: number;
  maxJumps: number;
  dropThroughTicks: number;
}

export interface BodyStats {
  width: number;
  height: number;
  crouchHeight: number;
}

export interface CharacterStats {
  id: string;
  maxHp: number;
  movement: MovementStats;
  body: BodyStats;
}

export interface FighterState {
  slot: 0 | 1;
  characterId: string;
  /** Feet position: bottom-center of the body. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: Facing;
  state: FighterStateName;
  /** Ticks spent in the current state (drives animation frames). */
  stateFrame: number;
  grounded: boolean;
  /** Jumps used since last landing (ground jump counts as 1). */
  jumpsUsed: number;
  /** While > 0, one-way platforms are ignored (dropping through). */
  dropThrough: number;
  hp: number;
  maxHp: number;
  /** Last tick's input, for press-edge detection (e.g. jump on press, not hold). */
  prevInput: InputFrame;
}

export interface MatchState {
  tick: number;
  /** Seeded RNG state (see rng.ts). Never use Math.random in the engine. */
  rngState: number;
  stage: StageDef;
  fighters: [FighterState, FighterState];
}
