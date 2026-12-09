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
      s = step(s, [NONE, NONE]);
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

  it('can reach the top platform with a double jump', () => {
    const top = stage.platforms[2];
    let s = soloMatch(top.x + top.w / 2);
    s = step(s, [inp({ up: true }), NONE]);
    s = run(s, 12);
    s = step(s, [inp({ up: true }), NONE]);
    s = runUntilGrounded(s);
    expect(s.fighters[0].y).toBe(top.y);
  });
});
