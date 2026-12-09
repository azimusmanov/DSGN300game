import { getMove } from './characters';
import { bodyRect, rectsOverlap } from './collision';
import { activeHitbox, applyHitFrom, canBeHit } from './combat';
import type { Facing, FighterState, MatchState, Projectile, Rect } from './types';

/**
 * Projectiles and delayed area strikes made by specials. Everything here is plain data in
 * MatchState and runs inside step(), so it stays deterministic.
 *
 * Per tick: spawn (a special just finished its startup) → move / count down → clashes
 * (two projectiles cancel; a forcefield erases enemy projectiles) → hits → remove dead ones.
 */

export function projectileRect(p: Projectile): Rect {
  return { x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h };
}

/** True while an area strike is live (projectiles are always live). */
export function isStriking(p: Projectile): boolean {
  return p.kind === 'projectile' || (p.age >= p.delay && p.age < p.delay + p.strikeActive);
}

export function spawnProjectiles(next: MatchState): void {
  for (const f of next.fighters) {
    if (f.state !== 'attack') continue;
    const move = getMove(f.characterId, f.move);
    const sp = move?.spawn;
    if (!move || !sp || f.stateFrame !== move.startup) continue;
    const ox = f.x + f.facing * (sp.offsetX ?? 0);
    const oy = f.y + (sp.offsetY ?? -60);
    const id = next.nextProjectileId++;
    let p: Projectile;
    if (sp.kind === 'projectile') {
      p = {
        id,
        owner: f.slot,
        move: f.move ?? '?',
        kind: 'projectile',
        x: ox,
        y: oy,
        w: sp.w,
        h: sp.h,
        vx: f.facing * (sp.speed ?? 8),
        facing: f.facing,
        traveled: 0,
        range: sp.range ?? 400,
        age: 0,
        delay: 0,
        strikeActive: 0,
        originX: ox,
        originY: oy,
        hit: false,
      };
    } else {
      // Area strike: centered on where the opponent stood when the special was pressed.
      const tx = Math.max(sp.w / 2, Math.min(next.stage.width - sp.w / 2, f.aimX));
      p = {
        id,
        owner: f.slot,
        move: f.move ?? '?',
        kind: 'area',
        x: tx,
        y: f.aimY - sp.h / 2,
        w: sp.w,
        h: sp.h,
        vx: 0,
        facing: f.facing,
        traveled: 0,
        range: 0,
        age: 0,
        delay: sp.delay ?? 30,
        strikeActive: sp.strikeActive ?? 6,
        originX: ox,
        originY: oy,
        hit: false,
      };
    }
    next.projectiles.push(p);
    next.events.push({ type: 'spawn', owner: f.slot, move: p.move, id, x: p.x, y: p.y });
  }
}

function remove(next: MatchState, p: Projectile, dead: Set<number>): void {
  if (dead.has(p.id)) return;
  dead.add(p.id);
  next.events.push({
    type: 'projectileGone',
    owner: p.owner,
    move: p.move,
    id: p.id,
    x: p.x,
    y: p.y,
  });
}

export function updateProjectiles(next: MatchState): void {
  if (!next.projectiles.length) return;
  const dead = new Set<number>();

  // Move and count down.
  for (const p of next.projectiles) {
    p.age++;
    if (p.kind === 'projectile') {
      p.x += p.vx;
      p.traveled += Math.abs(p.vx);
      if (p.traveled >= p.range || p.x < -p.w || p.x > next.stage.width + p.w)
        remove(next, p, dead);
    } else {
      if (p.age === p.delay)
        next.events.push({
          type: 'strike',
          owner: p.owner,
          move: p.move,
          id: p.id,
          x: p.x,
          y: p.y,
        });
      if (p.age >= p.delay + p.strikeActive) dead.add(p.id);
    }
  }

  // Two flying projectiles from different players cancel each other out.
  const flying = next.projectiles.filter((p) => p.kind === 'projectile' && !dead.has(p.id));
  for (let i = 0; i < flying.length; i++)
    for (let j = i + 1; j < flying.length; j++) {
      const a = flying[i];
      const b = flying[j];
      if (a.owner !== b.owner && rectsOverlap(projectileRect(a), projectileRect(b))) {
        remove(next, a, dead);
        remove(next, b, dead);
      }
    }

  // A forcefield (destroysProjectiles) erases enemy projectiles it touches.
  for (const f of next.fighters) {
    const move = getMove(f.characterId, f.move);
    const box = move?.destroysProjectiles ? activeHitbox(f) : null;
    if (!box) continue;
    for (const p of flying)
      if (p.owner !== f.slot && rectsOverlap(box, projectileRect(p))) remove(next, p, dead);
  }

  // Hits.
  for (const p of next.projectiles) {
    if (dead.has(p.id) || p.hit || !isStriking(p)) continue;
    const att: FighterState = next.fighters[p.owner];
    const def: FighterState = next.fighters[p.owner === 0 ? 1 : 0];
    const move = getMove(att.characterId, p.move);
    if (!move || !canBeHit(def)) continue;
    const box = projectileRect(p);
    if (!rectsOverlap(box, bodyRect(def))) continue;
    const dir: Facing = p.kind === 'projectile' ? (p.vx >= 0 ? 1 : -1) : def.x >= p.x ? 1 : -1;
    p.hit = true;
    applyHitFrom(next, att, def, move, box, p.move, dir);
    if (p.kind === 'projectile') dead.add(p.id);
  }

  if (dead.size) next.projectiles = next.projectiles.filter((p) => !dead.has(p.id));
}
