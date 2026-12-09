import { getCharacterStats } from './characters';
import { clampToWalls, findLanding, hasSupport, platformUnder } from './collision';
import type { FighterState, FighterStateName, InputFrame, StageDef } from './types';
import { INPUT_KEYS, NEUTRAL_INPUT } from './types';

export function createFighter(slot: 0 | 1, characterId: string, stage: StageDef): FighterState {
  const stats = getCharacterStats(characterId);
  return {
    slot,
    characterId,
    x: stage.spawnX[slot],
    y: stage.groundY,
    vx: 0,
    vy: 0,
    facing: slot === 0 ? 1 : -1,
    state: 'idle',
    stateFrame: 0,
    grounded: true,
    jumpsUsed: 0,
    dropThrough: 0,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    prevInput: { ...NEUTRAL_INPUT },
  };
}

/**
 * Coerce anything (undefined, a half-filled object from the network, truthy junk)
 * into a valid InputFrame. Left+right together cancel out.
 */
export function sanitizeInput(raw: unknown): InputFrame {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = { ...NEUTRAL_INPUT };
  for (const k of INPUT_KEYS) out[k] = src[k] === true;
  if (out.left && out.right) {
    out.left = false;
    out.right = false;
  }
  return out;
}

function setState(f: FighterState, s: FighterStateName): void {
  if (f.state !== s) {
    f.state = s;
    f.stateFrame = 0;
  }
}

/**
 * Advance one fighter's movement by one tick. Mutates `f` (the caller passes a
 * fresh copy, so step() stays pure from the outside).
 *
 * Order: read input → choose velocity/state → apply gravity → integrate →
 * resolve landing / walking off edges → walls → animation frame counter.
 */
export function updateFighterMovement(f: FighterState, input: InputFrame, stage: StageDef): void {
  const { movement: m } = getCharacterStats(f.characterId);
  const prevState = f.state;
  let restartAnim = false;
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const jumpPressed = input.up && !f.prevInput.up;

  if (f.dropThrough > 0) f.dropThrough--;

  if (f.grounded) {
    const onPlatform = platformUnder(stage, f.x, f.y) !== null;
    if (jumpPressed && input.down && onPlatform) {
      // Down + jump on a platform: drop through it.
      f.grounded = false;
      f.dropThrough = m.dropThroughTicks;
      f.jumpsUsed = 1;
      f.vy = 1;
      f.vx = dir * m.airSpeed;
      setState(f, 'fall');
    } else if (jumpPressed) {
      f.grounded = false;
      f.jumpsUsed = 1;
      f.vy = -m.jumpVelocity;
      f.vx = dir * m.airSpeed;
      setState(f, 'jump');
    } else if (input.down) {
      f.vx = 0;
      setState(f, 'crouch');
    } else if (dir !== 0) {
      f.vx = dir * m.walkSpeed;
      setState(f, 'walk');
    } else {
      f.vx = 0;
      setState(f, 'idle');
    }
  } else {
    if (jumpPressed && f.jumpsUsed < m.maxJumps) {
      f.jumpsUsed++;
      f.vy = -m.doubleJumpVelocity;
      f.state = 'jump';
      f.stateFrame = 0; // restart the jump animation for the double jump
      restartAnim = true;
    } else {
      f.vy = Math.min(f.vy + m.gravity, m.maxFallSpeed);
    }
    f.vx = dir * m.airSpeed;
  }

  // Integrate.
  const prevY = f.y;
  f.x += f.vx;
  f.y += f.vy;

  if (!f.grounded) {
    if (f.vy >= 0) {
      const landY = findLanding(stage, f.x, prevY, f.y, f.dropThrough > 0);
      if (landY !== null) {
        f.y = landY;
        f.vy = 0;
        f.grounded = true;
        f.jumpsUsed = 0;
        f.dropThrough = 0;
        setState(f, dir !== 0 ? 'walk' : 'idle');
      } else {
        setState(f, 'fall');
      }
    } else if (f.state !== 'jump') {
      setState(f, 'jump');
    }
  } else if (!hasSupport(stage, f.x, f.y)) {
    // Walked off a platform edge: you get one air jump left.
    f.grounded = false;
    f.jumpsUsed = Math.max(f.jumpsUsed, 1);
    setState(f, 'fall');
  }

  // Safety net: never sink below the floor.
  if (f.y > stage.groundY) {
    f.y = stage.groundY;
    f.vy = 0;
    f.grounded = true;
    f.jumpsUsed = 0;
  }

  clampToWalls(f, stage);

  if (f.state === prevState && !restartAnim) f.stateFrame++;
  f.prevInput = { ...input };
}

/** Grounded fighters turn to face their opponent; in the air you keep your facing. */
export function updateFacing(f: FighterState, opponentX: number): void {
  if (!f.grounded) return;
  if (opponentX > f.x) f.facing = 1;
  else if (opponentX < f.x) f.facing = -1;
}
