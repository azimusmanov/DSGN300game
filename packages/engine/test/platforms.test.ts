import { describe, expect, it } from 'vitest';
import { step } from '../src/step';
import stage from '../src/data/stages/odyssey.json';
import { inp, NONE, run, runUntilGrounded, soloMatch } from './helpers';

const left = stage.platforms[0];
const leftMid = left.x + left.w / 2;

describe('one-way platforms', () => {
  it('jumps up through a platform from below and lands on top of it', () => {
    let s = step(soloMatch(leftMid), [inp({ up: true }), NONE]);
    let passedAbove = false;
    for (let i = 0; i < 200 && !s.fighters[0].grounded; i++) {
      s = step(s, [inp({ up: i === 11 }), NONE]); // double jump near the apex
      if (s.fighters[0].y < left.y) passedAbove = true;
    }
    expect(passedAbove).toBe(true); // was not blocked from below
    expect(s.fighters[0].grounded).toBe(true);
    expect(s.fighters[0].y).toBe(left.y); // standing on top
  });

  it('falling from above lands on the platform', () => {
    const s = runUntilGrounded(soloMatch(leftMid, left.y - 100));
    expect(s.fighters[0].y).toBe(left.y);
  });

  it('missing the platform horizontally falls to the ground', () => {
    const s = runUntilGrounded(soloMatch(left.x + left.w + 30, left.y - 100));
    expect(s.fighters[0].y).toBe(stage.groundY);
  });

  it('walking off the edge makes you fall, with one air jump left', () => {
    let s = soloMatch(left.x + left.w - 5, left.y);
    s = run(s, 5, inp({ right: true }));
    expect(s.fighters[0].grounded).toBe(false);
    expect(s.fighters[0].state).toBe('fall');
    expect(s.fighters[0].jumpsUsed).toBe(1);
    s = runUntilGrounded(s);
    expect(s.fighters[0].y).toBe(stage.groundY);
  });

  it('down + jump drops through the platform to the ground', () => {
    let s = soloMatch(leftMid, left.y);
    s = step(s, [inp({ down: true }), NONE]);
    s = step(s, [inp({ down: true, up: true }), NONE]);
    expect(s.fighters[0].grounded).toBe(false);
    s = runUntilGrounded(s);
    expect(s.fighters[0].y).toBe(stage.groundY);
  });

  it('down + jump on the ground does not fall through the floor', () => {
    let s = soloMatch(500);
    s = step(s, [inp({ down: true }), NONE]);
    s = step(s, [inp({ down: true, up: true }), NONE]);
    s = runUntilGrounded(s);
    expect(s.fighters[0].y).toBe(stage.groundY);
  });

  it('can climb from a side platform to the top platform', () => {
    const top = stage.platforms[2];
    // Stand at the right edge of the left platform, jump toward the center.
    let s = soloMatch(left.x + left.w - 10, left.y);
    s = step(s, [inp({ up: true, right: true }), NONE]);
    for (let i = 0; i < 120 && !s.fighters[0].grounded; i++) {
      s = step(s, [inp({ up: i === 11, right: s.fighters[0].x < top.x + 40 }), NONE]);
    }
    expect(s.fighters[0].y).toBe(top.y);
  });

  it('a single + double jump from the ground reaches the high platforms (~190px)', () => {
    let s = soloMatch(80); // no platform above x=80
    s = step(s, [inp({ up: true }), NONE]);
    let peak = s.fighters[0].y;
    for (let i = 0; i < 200 && !(i > 0 && s.fighters[0].grounded); i++) {
      s = step(s, [inp({ up: i === 12 }), NONE]);
      peak = Math.min(peak, s.fighters[0].y);
    }
    const height = stage.groundY - peak;
    expect(height).toBeGreaterThan(175);
    expect(height).toBeLessThan(215);
  });
});
