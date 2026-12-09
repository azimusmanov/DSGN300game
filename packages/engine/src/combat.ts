import { getCharacterStats, getMove } from './characters';
import { bodyRect, rectsOverlap } from './collision';
import { setState } from './fighter';
import type { FighterState, MatchState, MoveData, Rect } from './types';

/** The attack's hitbox in world space, or null if the fighter isn't in active frames. */
export function activeHitbox(f: FighterState): Rect | null {
  if (f.state !== 'attack') return null;
  const move = getMove(f.characterId, f.move);
  if (!move) return null;
  if (f.stateFrame < move.startup || f.stateFrame >= move.startup + move.active) return null;
  return hitboxRect(f, move);
}

/** A move's hitbox in world space, mirrored when facing left. */
export function hitboxRect(f: FighterState, move: MoveData): Rect {
  const hb = move.hitbox;
  const x = f.facing === 1 ? f.x + hb.x : f.x - hb.x - hb.w;
  return { x, y: f.y + hb.y, w: hb.w, h: hb.h };
}

function canBeHit(f: FighterState): boolean {
  return (
    f.invuln <= 0 && f.state !== 'knockdown' && f.state !== 'getup' && f.state !== 'ko' && f.hp > 0
  );
}

function findHit(att: FighterState, def: FighterState): { move: MoveData; box: Rect } | null {
  if (att.moveHit || !canBeHit(def)) return null;
  const box = activeHitbox(att);
  const move = getMove(att.characterId, att.move);
  if (!box || !move) return null;
  return rectsOverlap(box, bodyRect(def)) ? { move, box } : null;
}

/**
 * Check both fighters' hitboxes against each other's hurtboxes. Both checks use
 * the same positions before any hit is applied, so simultaneous hits trade.
 */
export function resolveHits(next: MatchState): void {
  const [a, b] = next.fighters;
  const hitOnB = findHit(a, b);
  const hitOnA = findHit(b, a);
  if (hitOnB) applyHit(next, a, b, hitOnB.move, hitOnB.box);
  if (hitOnA) applyHit(next, b, a, hitOnA.move, hitOnA.box);
}

function applyHit(
  next: MatchState,
  att: FighterState,
  def: FighterState,
  move: MoveData,
  box: Rect,
): void {
  const c = getCharacterStats(def.characterId).combat;
  const moveId = att.move ?? '?';
  const fx = box.x + box.w / 2;
  const fy = box.y + box.h / 2;
  att.moveHit = true;

  const blocking = def.state === 'block' && def.grounded;
  if (blocking) {
    def.hp -= Math.max(1, Math.round(move.damage * c.chipDamageRatio));
    def.state = 'block';
    def.stateFrame = 0;
    def.stun = move.blockstun;
    def.vx = att.facing * c.blockPushback;
    next.hitstop = Math.max(next.hitstop, Math.ceil(move.hitstop / 2));
    next.events.push({ type: 'block', attacker: att.slot, move: moveId, x: fx, y: fy });
  } else {
    // A hit on someone still reeling continues the combo; otherwise a new one starts.
    def.comboHits = def.state === 'hitstun' ? def.comboHits + 1 : 1;
    const comboEnder = def.comboHits >= c.maxComboHits;
    const knockdown = move.knockdown || comboEnder;
    const kb = comboEnder
      ? {
          x: Math.max(move.knockback.x, c.comboEnderKnockback.x),
          y: Math.min(move.knockback.y, c.comboEnderKnockback.y),
        }
      : move.knockback;
    def.hp -= move.damage;
    def.move = null;
    def.vx = att.facing * kb.x;
    def.vy = kb.y;
    if (kb.y < 0) def.grounded = false;
    def.state = knockdown ? 'knockdown' : 'hitstun';
    def.stateFrame = 0;
    def.stun = knockdown ? c.knockdownTicks : move.hitstun;
    def.facing = att.facing === 1 ? -1 : 1; // turn toward whoever hit you
    next.hitstop = Math.max(next.hitstop, move.hitstop);
    next.events.push({
      type: 'hit',
      attacker: att.slot,
      move: moveId,
      damage: move.damage,
      x: fx,
      y: fy,
      knockdown,
      combo: def.comboHits,
    });
  }

  if (def.hp <= 0) {
    def.hp = 0;
    setState(def, 'ko');
    def.stun = 0;
    def.vx = att.facing * c.koKnockback.x;
    def.vy = c.koKnockback.y;
    def.grounded = false;
    next.events.push({ type: 'ko', loser: def.slot });
  }
}
