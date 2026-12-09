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
export type Slot = 0 | 1;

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

export interface Vec {
  x: number;
  y: number;
}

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
  name?: string;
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

/** Frame data for one attack. Hitbox is relative to the feet, facing right. */
export interface MoveData {
  startup: number;
  active: number;
  recovery: number;
  damage: number;
  hitstun: number;
  blockstun: number;
  /** Both fighters freeze this many ticks on hit (hit-pause). */
  hitstop: number;
  knockback: Vec;
  hitbox: Rect;
  knockdown: boolean;
}

export interface CombatStats {
  chipDamageRatio: number;
  blockPushback: number;
  groundFriction: number;
  knockdownTicks: number;
  getupTicks: number;
  getupInvulnTicks: number;
  koKnockback: Vec;
  /** The Nth unblocked hit in a row always knocks down, ending the combo. */
  maxComboHits: number;
  comboEnderKnockback: Vec;
}

export interface CharacterStats {
  id: string;
  maxHp: number;
  movement: MovementStats;
  body: BodyStats;
  moves: Record<string, MoveData>;
  combat: CombatStats;
}

export interface MatchRules {
  roundsToWin: number;
  maxRounds: number;
  roundSeconds: number;
  introTicks: number;
  roundEndTicks: number;
}

export interface FighterState {
  slot: Slot;
  characterId: string;
  /** Feet position: bottom-center of the body. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: Facing;
  state: FighterStateName;
  /** Ticks spent in the current state (drives animation frames and attack timing). */
  stateFrame: number;
  grounded: boolean;
  /** Jumps used since last landing (ground jump counts as 1). */
  jumpsUsed: number;
  /** While > 0, one-way platforms are ignored (dropping through). */
  dropThrough: number;
  hp: number;
  maxHp: number;
  /** Current attack's move id while state === 'attack'. */
  move: string | null;
  /** The current attack already connected (one hit per attack). */
  moveHit: boolean;
  /** Ticks left in hitstun / blockstun / knockdown / getup. */
  stun: number;
  /** While > 0 this fighter can't be hit. */
  invuln: number;
  /** Unblocked hits taken in the current combo (resets when you recover). */
  comboHits: number;
  /** Last tick's input, for press-edge detection (e.g. jump on press, not hold). */
  prevInput: InputFrame;
}

export type MatchPhase = 'intro' | 'fight' | 'roundEnd' | 'matchEnd';
export type RoundResult = Slot | 'draw';

/** Things that happened this tick, for the renderer (sound, sparks, shake). Never read by the sim. */
export type MatchEvent =
  | {
      type: 'hit';
      attacker: Slot;
      move: string;
      damage: number;
      x: number;
      y: number;
      knockdown: boolean;
      /** Hit number within the current combo (1, 2, 3). */
      combo: number;
    }
  | { type: 'block'; attacker: Slot; move: string; x: number; y: number }
  | { type: 'ko'; loser: Slot }
  | { type: 'timeout' }
  | { type: 'roundStart'; round: number }
  | { type: 'fight' }
  | { type: 'roundEnd'; winner: RoundResult }
  | { type: 'matchEnd'; winner: RoundResult };

export interface MatchState {
  tick: number;
  /** Seeded RNG state (see rng.ts). Never use Math.random in the engine. */
  rngState: number;
  stage: StageDef;
  rules: MatchRules;
  fighters: [FighterState, FighterState];
  phase: MatchPhase;
  /** Ticks spent in the current phase. */
  phaseTimer: number;
  round: number;
  wins: [number, number];
  /** Round clock in ticks remaining. */
  timer: number;
  roundWinner: RoundResult | null;
  matchWinner: RoundResult | null;
  /** While > 0 the whole sim is frozen (hit-pause). */
  hitstop: number;
  events: MatchEvent[];
}
