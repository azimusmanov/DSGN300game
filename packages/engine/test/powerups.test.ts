import { describe, expect, it } from 'vitest';
import { POWERUP_SPAWN } from '../src/powerups';
import { createMatch, step } from '../src/step';
import type { MatchState } from '../src/types';
import { inp, NONE, run } from './helpers';

function arena(): MatchState {
  const s = createMatch({ p1: 'standard', p2: 'pioneer', skipIntro: true });
  s.fighters[0].x = 200;
  s.fighters[1].x = 760;
  return s;
}

/** Put a grounded pickup of `kind` right at P1's feet. */
function dropOn(s: MatchState, kind: string): MatchState {
  const f = s.fighters[0];
  s.pickups = [{ id: 99, kind, x: f.x, y: f.y, vy: 0, grounded: true, age: 0 }];
  s.pickupTimer = 100000;
  return step(s, [NONE, NONE]);
}

describe('power-ups', () => {
  it('one drops after firstDelay and lands on a surface', () => {
    let s = run(arena(), POWERUP_SPAWN.firstDelay + 1);
    expect(s.pickups.length).toBe(1);
    s = run(s, 200);
    const p = s.pickups[0] ?? null;
    if (p) expect(p.grounded).toBe(true);
  });

  it('can be turned off', () => {
    const s = run(
      createMatch({ p1: 'standard', p2: 'pioneer', skipIntro: true, powerups: false }),
      900,
    );
    expect(s.pickups.length).toBe(0);
  });

  it('Hatch mac & cheese heals', () => {
    const s = arena();
    s.fighters[0].hp = 50;
    const after = dropOn(s, 'maccheese');
    expect(after.fighters[0].hp).toBe(75);
    expect(after.pickups.length).toBe(0);
  });

  it('Claude boosts damage while it lasts', () => {
    let s = dropOn(arena(), 'claude');
    expect(s.fighters[0].damageTicks).toBeGreaterThan(0);
    s.fighters[1].x = s.fighters[0].x + 60;
    s = step(s, [NONE, NONE]);
    const hp = s.fighters[1].hp;
    s = run(step(s, [inp({ punch: true }), NONE]), 20);
    expect(hp - s.fighters[1].hp).toBeGreaterThan(5); // punch is 5
  });

  it('Diet Coke speeds you up', () => {
    const base = run(arena(), 10, inp({ right: true })).fighters[0].x;
    const fast = run(dropOn(arena(), 'dietcoke'), 9, inp({ right: true })).fighters[0].x;
    expect(fast).toBeGreaterThan(base);
  });

  it('Spotify bass drop hits a nearby opponent', () => {
    const s = arena();
    s.fighters[1].x = s.fighters[0].x + 100;
    const after = dropOn(s, 'spotify');
    expect(after.fighters[1].hp).toBeLessThan(after.fighters[1].maxHp);
    expect(after.fighters[1].state).toBe('knockdown');
  });

  it('stays deterministic', () => {
    const play = () => JSON.stringify(run(arena(), 1500, inp({ right: true })));
    expect(play()).toBe(play());
  });
});
