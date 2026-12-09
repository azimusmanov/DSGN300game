import { getCharacterStats, getMove, moveTotalTicks } from './characters';
import { clampToWalls, findLanding, hasSupport, platformUnder } from './collision';
import type { FighterState, FighterStateName, InputFrame, Slot, StageDef } from './types';
import { INPUT_KEYS, NEUTRAL_INPUT } from './types';

/** States where the player is in control (can move, jump, block, start attacks). */
const CONTROLLABLE: ReadonlySet<FighterStateName> = new Set([
  'idle',
  'walk',
  'jump',
  'fall',
  'crouch',
  'block',
]);

export function isControllable(f: FighterState): boolean {
  return CONTROLLABLE.has(f.state) && !(f.state === 'block' && f.stun > 0);
}

export function createFighter(slot: Slot, characterId: string, stage: StageDef): FighterState {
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
    move: null,
    moveHit: false,
    stun: 0,
    invuln: 0,
    comboHits: 0,
    prevInput: { ...NEUTRAL_INPUT },
    cooldowns: [0, 0],
    aimX: 0,
    aimY: 0,
    damageMult: 1,
    damageTicks: 0,
    speedMult: 1,
    speedTicks: 0,
    defenseMult: 1,
    defenseTicks: 0,
    crouchHealTicks: 0,
    crouchHealAmount: 0,
    crouchHealEvery: 1,
    powerTicks: 0,
    powerMult: 1,
    powerKnockback: 1,
    drainAmount: 0,
    drainEvery: 1,
    dotTicks: 0,
    dotAmount: 0,
    dotEvery: 1,
    jumpMult: 1,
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

export function setState(f: FighterState, s: FighterStateName): void {
  if (f.state !== s) {
    f.state = s;
    f.stateFrame = 0;
  }
}

/** Enter a state and restart its frame counter even if we're already in it. */
function enterState(f: FighterState, s: FighterStateName): void {
  f.state = s;
  f.stateFrame = 0;
}

/**
 * Advance one fighter by one tick. Mutates `f` (step() passes a fresh copy, so
 * step stays pure from the outside).
 *
 * `canAct` is false outside the fight phase (intro, round end): the fighter
 * still falls and slides, but ignores buttons.
 *
 * Order: timers → state logic (input or stun) → gravity → integrate →
 * landing / walking off edges → walls → frame counter.
 */
export function updateFighter(
  f: FighterState,
  rawInput: InputFrame,
  stage: StageDef,
  canAct: boolean,
  opponent: { x: number; y: number } = { x: f.x, y: f.y },
): void {
  const stats = getCharacterStats(f.characterId);
  // Speed power-up: scaled copy of the movement stats while it lasts.
  const m =
    f.speedTicks > 0
      ? {
          ...stats.movement,
          walkSpeed: stats.movement.walkSpeed * f.speedMult,
          airSpeed: stats.movement.airSpeed * f.speedMult,
          jumpVelocity: stats.movement.jumpVelocity * f.jumpMult,
          doubleJumpVelocity: stats.movement.doubleJumpVelocity * f.jumpMult,
        }
      : stats.movement;
  const c = stats.combat;
  const input = canAct ? rawInput : NEUTRAL_INPUT;
  const pressed = (k: keyof InputFrame) => input[k] && !f.prevInput[k];
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  const stateBefore = f.state;
  let frameRestarted = false;
  let skipGravity = false;

  if (f.dropThrough > 0) f.dropThrough--;
  if (f.invuln > 0) f.invuln--;
  if (f.cooldowns[0] > 0) f.cooldowns[0]--;
  if (f.cooldowns[1] > 0) f.cooldowns[1]--;
  if (f.damageTicks > 0 && --f.damageTicks === 0) f.damageMult = 1;
  if (f.speedTicks > 0 && --f.speedTicks === 0) {
    f.speedMult = 1;
    f.jumpMult = 1;
  }
  if (f.dotTicks > 0) {
    // Instagram (doomscrolling): lose HP in small steps; never KOs on its own.
    f.dotTicks--;
    if (f.hp > 1 && f.dotTicks % Math.max(1, f.dotEvery) === 0)
      f.hp = Math.max(1, f.hp - f.dotAmount);
  }
  if (f.defenseTicks > 0 && --f.defenseTicks === 0) f.defenseMult = 1;
  if (f.crouchHealTicks > 0) {
    f.crouchHealTicks--;
    // Heals only while holding the crouching guard (not while reeling from a hit).
    const crouching = f.state === 'block' && f.grounded && f.stun <= 0;
    if (crouching && f.hp > 0 && f.crouchHealTicks % Math.max(1, f.crouchHealEvery) === 0)
      f.hp = Math.min(f.maxHp, f.hp + f.crouchHealAmount);
  }
  if (f.powerTicks > 0) {
    f.powerTicks--;
    if (f.hp > 1 && f.powerTicks % Math.max(1, f.drainEvery) === 0)
      f.hp = Math.max(1, f.hp - f.drainAmount);
    if (f.powerTicks === 0) {
      f.powerMult = 1;
      f.powerKnockback = 1;
    }
  }

  const startAttack = (moveId: string) => {
    if (!getMove(f.characterId, moveId)) return false;
    enterState(f, 'attack');
    frameRestarted = true;
    f.move = moveId;
    f.moveHit = false;
    if (f.grounded) f.vx = 0;
    return true;
  };

  /**
   * Special button = special1, ↓ + special (or the alt special key) = special2.
   * A character without a special2 uses special1 for both. Ground only, and only off cooldown.
   */
  const startSpecial = () => {
    if (!f.grounded || !(pressed('special1') || pressed('special2'))) return false;
    const wantsAlt = pressed('special2') || input.down;
    const hasAlt = !!getMove(f.characterId, 'special2');
    const idx = wantsAlt && hasAlt ? 1 : 0;
    const id = idx === 1 ? 'special2' : 'special1';
    const move = getMove(f.characterId, id);
    if (!move || f.cooldowns[idx] > 0) return false;
    if (!startAttack(id)) return false;
    f.cooldowns[idx] = move.cooldown ?? 0;
    f.aimX = opponent.x;
    f.aimY = opponent.y;
    return true;
  };

  if (isControllable(f)) {
    // ---- Player in control ----
    const attacked =
      startSpecial() ||
      (pressed('kick') && input.down && f.grounded && startAttack('sweep')) ||
      (pressed('punch') && startAttack('punch')) ||
      (pressed('kick') && startAttack('kick'));

    if (!attacked) {
      const jumpPressed = pressed('up');
      if (f.grounded) {
        if (jumpPressed && input.down && platformUnder(stage, f.x, f.y)) {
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
          skipGravity = true;
          setState(f, 'jump');
        } else if (input.down) {
          // Holding down = crouching guard.
          f.vx = 0;
          setState(f, 'block');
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
          skipGravity = true;
          enterState(f, 'jump');
          frameRestarted = true;
        }
        f.vx = dir * m.airSpeed;
      }
    }
  } else {
    // ---- Not in control: attacks play out, stun counts down ----
    if (f.grounded) f.vx *= c.groundFriction;
    switch (f.state) {
      case 'attack': {
        const move = getMove(f.characterId, f.move);
        // Chains: once an attack has connected, its recovery can be cancelled into
        // another attack. The defender's combo cap (maxComboHits) keeps this to 3 hits.
        const inRecovery = !!move && f.stateFrame >= move.startup + move.active;
        if (f.moveHit && inRecovery) {
          const chained =
            (pressed('kick') && input.down && f.grounded && startAttack('sweep')) ||
            (pressed('punch') && startAttack('punch')) ||
            (pressed('kick') && startAttack('kick'));
          if (chained) break;
        }
        if (!move || f.stateFrame >= moveTotalTicks(move) - 1) {
          f.move = null;
          setState(f, f.grounded ? 'idle' : 'fall');
        }
        break;
      }
      case 'block': // in blockstun
      case 'hitstun':
        f.stun--;
        if (f.stun <= 0) {
          f.stun = 0;
          setState(f, f.grounded ? 'idle' : 'fall');
        }
        break;
      case 'knockdown':
        if (f.grounded) f.stun--;
        if (f.grounded && f.stun <= 0) {
          setState(f, 'getup');
          f.stun = c.getupTicks;
          f.invuln = c.getupTicks + c.getupInvulnTicks;
          f.vx = 0;
        }
        break;
      case 'getup':
        f.stun--;
        if (f.stun <= 0) {
          f.stun = 0;
          setState(f, 'idle');
        }
        break;
      case 'ko':
      case 'victory':
      default:
        break;
    }
  }

  // ---- Physics ----
  if (!f.grounded && !skipGravity) f.vy = Math.min(f.vy + m.gravity, m.maxFallSpeed);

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
        if (f.state === 'jump' || f.state === 'fall') {
          setState(f, dir !== 0 ? 'walk' : 'idle');
          if (dir === 0) f.vx = 0;
        } else if (f.state === 'attack') {
          // Landing cancels an air attack.
          f.move = null;
          f.vx = 0;
          setState(f, 'idle');
        }
      } else if (f.state === 'jump') {
        setState(f, 'fall');
      }
    }
  } else if (!hasSupport(stage, f.x, f.y)) {
    // Walked (or got knocked) off a platform edge: you get one air jump left.
    f.grounded = false;
    f.jumpsUsed = Math.max(f.jumpsUsed, 1);
    if (isControllable(f)) setState(f, 'fall');
  }

  // Safety net: never sink below the floor.
  if (f.y > stage.groundY) {
    f.y = stage.groundY;
    f.vy = 0;
    f.grounded = true;
    f.jumpsUsed = 0;
  }

  clampToWalls(f, stage);

  if (f.state === stateBefore && !frameRestarted) f.stateFrame++;
  f.prevInput = { ...rawInput };
}

/** Grounded fighters in control turn to face their opponent; otherwise facing is kept. */
export function updateFacing(f: FighterState, opponentX: number): void {
  if (!f.grounded || !isControllable(f)) return;
  if (opponentX > f.x) f.facing = 1;
  else if (opponentX < f.x) f.facing = -1;
}
