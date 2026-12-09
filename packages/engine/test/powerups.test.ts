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

  it('Diet Coke: take less damage', () => {
    const hit = (s: MatchState) => {
      s.fighters[1].x = s.fighters[0].x + 60;
      let t = step(s, [NONE, NONE]);
      const hp = t.fighters[0].hp;
      t = run(step(t, [NONE, inp({ kick: true })]), 25);
      return hp - t.fighters[0].hp;
    };
    expect(hit(dropOn(arena(), 'dietcoke'))).toBeLessThan(hit(dropOn(arena(), 'nothing')));
  });

  it('Iced Matcha heals only while crouching', () => {
    let s = arena();
    s.fighters[0].hp = 50;
    s = dropOn(s, 'matcha');
    const stand = run(s, 60).fighters[0].hp;
    const crouch = run(s, 60, inp({ down: true })).fighters[0].hp;
    expect(stand).toBe(50);
    expect(crouch).toBeGreaterThan(50);
  });

  it('Pre-workout hits harder but drains you (never below 1)', () => {
    let s = dropOn(arena(), 'preworkout');
    s.fighters[1].x = s.fighters[0].x + 60;
    s = step(s, [NONE, NONE]);
    const opp = s.fighters[1].hp;
    const me = s.fighters[0].hp;
    s = run(step(s, [inp({ punch: true }), NONE]), 70);
    expect(opp - s.fighters[1].hp).toBeGreaterThan(5);
    expect(s.fighters[0].hp).toBeLessThan(me);
    const low = dropOn(Object.assign(arena(), {}), 'preworkout');
    low.fighters[0].hp = 2;
    expect(run(low, 400).fighters[0].hp).toBe(1);
  });

  it('frequency high drops sooner than low', () => {
    const first = (f: 'low' | 'high') => {
      let s = createMatch({ p1: 'standard', p2: 'pioneer', skipIntro: true, powerupFrequency: f });
      for (let i = 0; i < 2000; i++) {
        s = step(s, [NONE, NONE]);
        if (s.pickups.length) return i;
      }
      return 9999;
    };
    expect(first('high')).toBeLessThan(first('low'));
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

describe('reverse power-ups', () => {
  it('Instagram: doomscroll drains 8 HP over 2 s, never below 1', () => {
    let s = dropOn(arena(), 'instagram');
    const hp0 = s.fighters[0].hp;
    expect(s.fighters[0].dotTicks).toBeGreaterThan(0);
    s = run(s, 130);
    expect(hp0 - s.fighters[0].hp).toBe(8);
    expect(s.fighters[0].dotTicks).toBe(0);
    const low = arena();
    low.fighters[0].hp = 3;
    expect(run(dropOn(low, 'instagram'), 130).fighters[0].hp).toBe(1);
  });

  it('Phone: distracted = slower walk and lower jump for 4 s, then back to normal', () => {
    const walk = (s: MatchState) => {
      const x = s.fighters[0].x;
      return run(s, 30, inp({ right: true }), NONE).fighters[0].x - x;
    };
    const normal = walk(arena());
    const s = dropOn(arena(), 'phone');
    expect(s.fighters[0].speedMult).toBeLessThan(1);
    expect(s.fighters[0].jumpMult).toBeLessThan(1);
    expect(walk(s)).toBeLessThan(normal * 0.7);
    const later = run(s, 260);
    expect(later.fighters[0].speedMult).toBe(1);
    expect(later.fighters[0].jumpMult).toBe(1);
  });

  it('same seed, same pickups: deterministic', () => {
    const a = run(arena(), 3000);
    const b = run(arena(), 3000);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
