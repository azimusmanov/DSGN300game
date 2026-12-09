import type { FighterState, PlatformDef, Rect, StageDef } from './types';
import { getCharacterStats } from './characters';

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** The fighter's body (pushbox/hurtbox) in world space. */
export function bodyRect(f: FighterState): Rect {
  const { body } = getCharacterStats(f.characterId);
  const low =
    f.state === 'crouch' ||
    f.state === 'block' ||
    f.state === 'knockdown' ||
    f.state === 'getup' ||
    f.state === 'ko';
  const h = low ? body.crouchHeight : body.height;
  return { x: f.x - body.width / 2, y: f.y - h, w: body.width, h };
}

function onPlatformX(p: PlatformDef, x: number): boolean {
  return x >= p.x && x <= p.x + p.w;
}

/**
 * Where a falling fighter lands this tick, if anywhere.
 * One-way rule: you land on a platform only if your feet were at or above its
 * top last tick and are at or below it now. Rising through it never lands.
 * The ground is always solid.
 */
export function findLanding(
  stage: StageDef,
  x: number,
  prevY: number,
  newY: number,
  ignorePlatforms: boolean,
): number | null {
  let best: number | null = null;
  if (!ignorePlatforms) {
    for (const p of stage.platforms) {
      if (prevY <= p.y && newY >= p.y && onPlatformX(p, x)) {
        // The highest platform crossed is the one we hit first.
        if (best === null || p.y < best) best = p.y;
      }
    }
  }
  if (best !== null) return best;
  return newY >= stage.groundY ? stage.groundY : null;
}

/** The platform a grounded fighter is standing on, or null if on the ground (or nothing). */
export function platformUnder(stage: StageDef, x: number, y: number): PlatformDef | null {
  for (const p of stage.platforms) {
    if (p.y === y && onPlatformX(p, x)) return p;
  }
  return null;
}

export function hasSupport(stage: StageDef, x: number, y: number): boolean {
  return y >= stage.groundY || platformUnder(stage, x, y) !== null;
}

/** Stage edges are walls: keep the whole body inside the arena. */
export function clampToWalls(f: FighterState, stage: StageDef): void {
  const half = getCharacterStats(f.characterId).body.width / 2;
  if (f.x < half) f.x = half;
  if (f.x > stage.width - half) f.x = stage.width - half;
}

/**
 * Fighters can't stand inside each other. If bodies overlap, push them apart
 * horizontally (half each). If one is pinned on a wall, the other takes the rest.
 */
export function separateFighters(a: FighterState, b: FighterState, stage: StageDef): void {
  const ra = bodyRect(a);
  const rb = bodyRect(b);
  if (!rectsOverlap(ra, rb)) return;

  // Who is on the left? Ties are broken by slot so the result is deterministic.
  const aLeft = a.x < b.x || (a.x === b.x && a.slot < b.slot);
  const [left, right] = aLeft ? [a, b] : [b, a];
  const [rl, rr] = aLeft ? [ra, rb] : [rb, ra];
  const overlap = rl.x + rl.w - rr.x;
  if (overlap <= 0) return;

  left.x -= overlap / 2;
  right.x += overlap / 2;
  clampToWalls(left, stage);
  clampToWalls(right, stage);

  const remaining = bodyRect(left).x + bodyRect(left).w - bodyRect(right).x;
  if (remaining > 0) {
    // One of them hit a wall; push the other one the rest of the way.
    const half = getCharacterStats(left.characterId).body.width / 2;
    if (left.x <= half) right.x += remaining;
    else left.x -= remaining;
    clampToWalls(left, stage);
    clampToWalls(right, stage);
  }
}
