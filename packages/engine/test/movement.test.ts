import { describe, expect, it } from 'vitest';
import { bodyRect, rectsOverlap } from '../src/collision';
import { sanitizeInput } from '../src/fighter';
import { getCharacterStats } from '../src/characters';
import { createMatch, step } from '../src/step';
import { NEUTRAL_INPUT } from '../src/types';
import { inp, NONE, run, runUntilGrounded, soloMatch } from './helpers';

const stats = getCharacterStats('standard');
const m = stats.movement;
const body = stats.body;

describe('standing and walking', () => {
  it('spawns both fighters on the ground, facing each other', () => {
    const s = createMatch({ p1: 'standard', p2: 'sidequest', skipIntro: true });
    const [a, b] = s.fighters;
    expect(a.y).toBe(s.stage.groundY);
    expect(b.y).toBe(s.stage.groundY);
    expect(a.grounded && b.grounded).toBe(true);
    expect(a.facing).toBe(1);
    expect(b.facing).toBe(-1);
  });

  it('stays still and idle with no input', () => {
    const s = run(soloMatch(300), 60);
    expect(s.fighters[0].x).toBe(300);
    expect(s.fighters[0].y).toBe(s.stage.groundY);
    expect(s.fighters[0].state).toBe('idle');
  });

  it('walks at walkSpeed px/tick', () => {
    const s = run(soloMatch(300), 10, inp({ right: true }));
    expect(s.fighters[0].x).toBeCloseTo(
      300 + 10 * getCharacterStats('standard').movement.walkSpeed,
    );
    expect(s.fighters[0].state).toBe('walk');
    const back = run(s, 10, inp({ left: true }));
    expect(back.fighters[0].x).toBeCloseTo(300);
  });

  it('stops at the stage walls (no ring-outs)', () => {
    const left = run(soloMatch(300), 300, inp({ left: true }));
    expect(left.fighters[0].x).toBe(body.width / 2);
    const s = soloMatch(500);
    s.fighters[1].x = 30; // park P2 on the left instead
    const right = run(s, 300, inp({ right: true }));
    expect(right.fighters[0].x).toBe(s.stage.width - body.width / 2);
  });

  it('holding down is a crouching guard: no movement, shorter body', () => {
    const s = run(soloMatch(300), 5, inp({ down: true, right: true }));
    expect(s.fighters[0].state).toBe('block');
    expect(s.fighters[0].x).toBe(300);
    expect(bodyRect(s.fighters[0]).h).toBe(body.crouchHeight);
  });

  it('turns to face the opponent when grounded', () => {
    const s = soloMatch(600);
    s.fighters[1].x = 200;
    const next = step(s, [NONE, NONE]);
    expect(next.fighters[0].facing).toBe(-1);
    expect(next.fighters[1].facing).toBe(1);
  });
});

describe('jumping', () => {
  it('jumps on press, arcs up, and lands back on the ground', () => {
    let s = step(soloMatch(500), [inp({ up: true }), NONE]);
    expect(s.fighters[0].grounded).toBe(false);
    expect(s.fighters[0].state).toBe('jump');
    expect(s.fighters[0].vy).toBeLessThan(0);
    let peak = s.fighters[0].y;
    for (let i = 0; i < 200 && !s.fighters[0].grounded; i++) {
      s = step(s, [NONE, NONE]);
      peak = Math.min(peak, s.fighters[0].y);
    }
    expect(s.fighters[0].grounded).toBe(true);
    expect(s.fighters[0].y).toBe(s.stage.groundY);
    // One jump peaks at about v^2 / 2g (the arc the movement stats describe).
    const apex = (m.jumpVelocity * m.jumpVelocity) / (2 * m.gravity);
    expect(s.stage.groundY - peak).toBeGreaterThan(apex - 10);
    expect(s.stage.groundY - peak).toBeLessThan(apex + 10);
  });

  it('holding jump does not re-jump after landing (press, not hold)', () => {
    const s = run(soloMatch(500), 240, inp({ up: true }));
    expect(s.fighters[0].grounded).toBe(true);
    expect(s.fighters[0].state).toBe('idle');
  });

  it('allows exactly one double jump in the air', () => {
    let s = step(soloMatch(500), [inp({ up: true }), NONE]);
    s = run(s, 10); // release
    s = step(s, [inp({ up: true }), NONE]); // double jump
    expect(s.fighters[0].jumpsUsed).toBe(2);
    expect(s.fighters[0].vy).toBe(-m.doubleJumpVelocity);
    s = run(s, 3);
    const vyBefore = s.fighters[0].vy;
    s = step(s, [inp({ up: true }), NONE]); // triple jump: ignored
    expect(s.fighters[0].jumpsUsed).toBe(2);
    expect(s.fighters[0].vy).toBeCloseTo(vyBefore + m.gravity);
    s = runUntilGrounded(s);
    expect(s.fighters[0].jumpsUsed).toBe(0); // reset on landing
  });

  it('steers in the air', () => {
    const s = run(soloMatch(400), 12, inp({ up: true, right: true }));
    expect(s.fighters[0].x).toBeCloseTo(400 + 12 * m.airSpeed);
  });

  it('caps fall speed', () => {
    const s = run(soloMatch(80, 0), 25); // x=80: no platform below; still airborne
    expect(s.fighters[0].grounded).toBe(false);
    expect(s.fighters[0].vy).toBe(m.maxFallSpeed);
  });
});

describe('fighter vs fighter', () => {
  it('fighters cannot walk through each other', () => {
    const s = createMatch({ p1: 'standard', p2: 'pioneer', skipIntro: true });
    let cur = s;
    for (let i = 0; i < 200; i++) {
      cur = step(cur, [inp({ right: true }), inp({ left: true })]);
      const [a, b] = cur.fighters;
      expect(rectsOverlap(bodyRect(a), bodyRect(b))).toBe(false);
    }
    expect(cur.fighters[0].x).toBeLessThan(cur.fighters[1].x);
  });

  it('a fighter pinned on the wall pushes the other out, not into the wall', () => {
    const s = createMatch({ p1: 'standard', p2: 'pioneer', skipIntro: true });
    const wall = body.width / 2; // feet x when touching the left wall
    s.fighters[0].x = wall;
    s.fighters[1].x = wall + 18;
    const next = step(s, [NONE, NONE]);
    expect(next.fighters[0].x).toBe(wall);
    expect(next.fighters[1].x).toBeGreaterThanOrEqual(wall + body.width);
  });
});

describe('engine guarantees', () => {
  it('step() is pure: it does not mutate the input state', () => {
    const s = createMatch({ p1: 'standard', p2: 'pioneer', skipIntro: true });
    const snapshot = JSON.stringify(s);
    step(s, [inp({ right: true, up: true }), inp({ left: true })]);
    expect(JSON.stringify(s)).toBe(snapshot);
  });

  it('is deterministic: same inputs give the identical match', () => {
    const keys = ['left', 'right', 'up', 'down'] as const;
    const script = Array.from({ length: 600 }, (_, i) => [
      inp({ [keys[(i * 7) % 4]]: true, up: i % 23 === 0 }),
      inp({ [keys[(i * 3) % 4]]: true, up: i % 17 === 0 }),
    ]) as [ReturnType<typeof inp>, ReturnType<typeof inp>][];
    const play = () =>
      script.reduce(
        (s, ins) => step(s, ins),
        createMatch({ p1: 'standard', p2: 'sidequest', skipIntro: true }),
      );
    expect(JSON.stringify(play())).toBe(JSON.stringify(play()));
  });

  it('sanitizes garbage input instead of crashing', () => {
    expect(sanitizeInput(undefined)).toEqual(NEUTRAL_INPUT);
    expect(sanitizeInput('lol')).toEqual(NEUTRAL_INPUT);
    expect(sanitizeInput({ punch: 1, kick: true })).toEqual({ ...NEUTRAL_INPUT, kick: true });
    expect(sanitizeInput({ left: true, right: true })).toEqual(NEUTRAL_INPUT);
    const s = createMatch({ p1: 'standard', p2: 'pioneer', skipIntro: true });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(() => step(s, [null as any, { up: 'yes' } as any])).not.toThrow();
  });

  it('unknown character ids fall back to base stats', () => {
    const s = createMatch({ p1: 'nonsense', p2: 'pioneer', skipIntro: true });
    expect(s.fighters[0].hp).toBe(s.fighters[0].maxHp);
    expect(() => run(s, 10, inp({ right: true }))).not.toThrow();
  });
});
