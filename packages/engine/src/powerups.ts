import { bodyRect, findLanding, rectsOverlap } from './collision';
import { applyHitFrom, canBeHit } from './combat';
import { nextInt } from './rng';
import data from './data/powerups.json';
import type { FighterState, MatchState, MoveData, Pickup, Rect, Slot } from './types';

/**
 * Random power-ups (Smash style). Every few seconds of fight one drops from the top at a
 * random x, falls onto a platform or the floor, and sits there for a while. The first
 * fighter to touch it gets its effect. All randomness uses the match's seeded RNG, so
 * matches stay deterministic. Items and effects live in data/powerups.json.
 */

interface Effect {
  type: 'buff' | 'heal' | 'shockwave' | 'crouchHeal' | 'power' | 'dot' | 'slow';
  jump?: number;
  stat?: 'damage' | 'speed' | 'defense';
  every?: number;
  drain?: number;
  drainEvery?: number;
  mult?: number;
  ticks?: number;
  amount?: number;
  damage?: number;
  radius?: number;
  knockback?: { x: number; y: number } | number;
  heal?: number;
}
interface Item {
  name: string;
  label: string;
  /** Reverse power-up (hurts whoever grabs it). */
  bad?: boolean;
  weight: number;
  effect: Effect;
}

export const POWERUP_SPAWN = data.spawn;
export const POWERUP_ITEMS = data.items as Record<string, Item>;
const ITEM_IDS = Object.keys(POWERUP_ITEMS);

/** Shockwave hits reuse the normal hit code with a synthetic move per item (built once). */
const SHOCK_MOVES = new Map<string, MoveData>();
function shockMove(kind: string, e: Effect): MoveData {
  let m = SHOCK_MOVES.get(kind);
  if (!m) {
    m = {
      startup: 0,
      active: 1,
      recovery: 0,
      damage: e.damage ?? 8,
      hitstun: 24,
      blockstun: 14,
      hitstop: 6,
      knockback: typeof e.knockback === 'object' ? e.knockback : { x: 8, y: -6 },
      hitbox: { x: 0, y: 0, w: 0, h: 0 },
      knockdown: true,
    };
    SHOCK_MOVES.set(kind, m);
  }
  return m;
}

export function pickupRect(p: Pickup): Rect {
  const s = POWERUP_SPAWN.size;
  return { x: p.x - s / 2, y: p.y - s, w: s, h: s };
}

function roll(next: MatchState, min: number, max: number): number {
  const r = nextInt(next.rngState, min, max);
  next.rngState = r.rngState;
  return r.value;
}

function pickKind(next: MatchState): string {
  const total = ITEM_IDS.reduce((t, id) => t + (POWERUP_ITEMS[id].weight || 0), 0);
  let r = roll(next, 0, Math.max(0, total - 1));
  for (const id of ITEM_IDS) {
    r -= POWERUP_ITEMS[id].weight || 0;
    if (r < 0) return id;
  }
  return ITEM_IDS[0];
}

function apply(next: MatchState, f: FighterState, kind: string): void {
  const e = POWERUP_ITEMS[kind]?.effect;
  if (!e) return;
  if (e.type === 'buff') {
    if (e.stat === 'damage') {
      f.damageMult = e.mult ?? 1.5;
      f.damageTicks = e.ticks ?? 480;
    } else if (e.stat === 'defense') {
      f.defenseMult = e.mult ?? 0.6;
      f.defenseTicks = e.ticks ?? 480;
    } else {
      f.speedMult = e.mult ?? 1.4;
      f.speedTicks = e.ticks ?? 480;
    }
  } else if (e.type === 'crouchHeal') {
    f.crouchHealTicks = e.ticks ?? 480;
    f.crouchHealAmount = e.amount ?? 2;
    f.crouchHealEvery = e.every ?? 12;
  } else if (e.type === 'power') {
    f.powerTicks = e.ticks ?? 480;
    f.powerMult = e.mult ?? 1.6;
    f.powerKnockback = typeof e.knockback === 'number' ? e.knockback : 1.5;
    f.drainAmount = e.drain ?? 1;
    f.drainEvery = e.drainEvery ?? 30;
  } else if (e.type === 'dot') {
    f.dotTicks = e.ticks ?? 120;
    f.dotAmount = e.amount ?? 2;
    f.dotEvery = e.every ?? 30;
  } else if (e.type === 'slow') {
    f.speedMult = e.mult ?? 0.55;
    f.jumpMult = e.jump ?? 0.8;
    f.speedTicks = e.ticks ?? 240;
  } else if (e.type === 'heal') {
    f.hp = Math.min(f.maxHp, f.hp + (e.amount ?? 20));
  } else if (e.type === 'shockwave') {
    if (e.heal) f.hp = Math.min(f.maxHp, f.hp + e.heal);
    const opp = next.fighters[f.slot === 0 ? 1 : 0];
    const r = e.radius ?? 160;
    if (canBeHit(opp) && Math.abs(opp.x - f.x) <= r && Math.abs(opp.y - f.y) <= r) {
      const box: Rect = { x: f.x - r, y: f.y - r, w: r * 2, h: r };
      applyHitFrom(next, f, opp, shockMove(kind, e), box, `pickup:${kind}`, opp.x >= f.x ? 1 : -1);
    }
  }
}

export function updatePickups(next: MatchState): void {
  const S = POWERUP_SPAWN;
  // Drop a new one on a timer (only during the fight, one at a time by default).
  if (next.pickupTimer > 0) next.pickupTimer--;
  if (next.pickupTimer <= 0 && next.pickups.length < S.maxOnStage && ITEM_IDS.length) {
    const kind = pickKind(next);
    const x = roll(next, 80, next.stage.width - 80);
    const id = next.nextProjectileId++;
    next.pickups.push({ id, kind, x, y: -20, vy: 0, grounded: false, age: 0 });
    next.events.push({ type: 'pickupSpawn', kind, id, x });
    next.pickupTimer = Math.round(
      (S.interval + roll(next, -S.intervalSpread, S.intervalSpread)) * (next.pickupRate ?? 1),
    );
  }
  if (!next.pickups.length) return;

  let removed = false;
  for (const p of next.pickups) {
    p.age++;
    if (!p.grounded) {
      const prevY = p.y;
      p.vy = Math.min(p.vy + S.gravity, S.maxFallSpeed);
      p.y += p.vy;
      const land = findLanding(next.stage, p.x, prevY, p.y, false);
      if (land !== null) {
        p.y = land;
        p.vy = 0;
        p.grounded = true;
      } else if (p.y >= next.stage.groundY) {
        p.y = next.stage.groundY;
        p.grounded = true;
      }
    }
    // First fighter to touch it gets it (slot order breaks ties, deterministic).
    const box = pickupRect(p);
    for (const f of next.fighters) {
      if (f.hp <= 0 || f.state === 'ko' || !rectsOverlap(box, bodyRect(f))) continue;
      apply(next, f, p.kind);
      next.events.push({
        type: 'pickup',
        slot: f.slot as Slot,
        kind: p.kind,
        id: p.id,
        x: p.x,
        y: p.y,
      });
      p.age = -1; // mark taken
      removed = true;
      break;
    }
    if (p.age >= 0 && p.age > S.lifetime) {
      next.events.push({ type: 'pickupGone', kind: p.kind, id: p.id });
      p.age = -1;
      removed = true;
    }
  }
  if (removed) next.pickups = next.pickups.filter((p) => p.age >= 0);
}
