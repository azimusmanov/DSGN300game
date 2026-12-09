import { describe, expect, it } from 'vitest';
import { getCharacterStats } from '../src/characters';
import { createMatch, step } from '../src/step';
import type { MatchState } from '../src/types';
import { inp, NONE, run } from './helpers';

function duel(p1: string, p2: string, gap: number): MatchState {
  const s = createMatch({ p1, p2, skipIntro: true });
  s.fighters[0].x = 300;
  s.fighters[1].x = 300 + gap;
  return step(s, [NONE, NONE]);
}

const SP = inp({ special1: true });
const ALT = inp({ down: true, special1: true });

describe('specials', () => {
  it('Offer Letter flies forward and hits at range', () => {
    let s = duel('standard', 'pioneer', 400);
    const hp = s.fighters[1].hp;
    s = step(s, [SP, NONE]);
    expect(s.fighters[0].move).toBe('special1');
    let spawned = false;
    for (let i = 0; i < 90; i++) {
      s = step(s, [NONE, NONE]);
      if (s.projectiles.length) spawned = true;
    }
    expect(spawned).toBe(true);
    expect(s.fighters[1].hp).toBeLessThan(hp);
    expect(s.projectiles.length).toBe(0);
  });

  it('cooldown blocks a second use right away', () => {
    let s = duel('standard', 'pioneer', 400);
    s = run(s, 1, SP);
    s = run(s, 40);
    expect(s.fighters[0].cooldowns[0]).toBeGreaterThan(0);
    s = step(s, [SP, NONE]);
    expect(s.fighters[0].state).not.toBe('attack');
  });

  it('Binary Blast fades after medium range', () => {
    let s = duel('pioneer', 'standard', 700);
    const hp = s.fighters[1].hp;
    s = run(s, 1, SP);
    s = run(s, 80);
    expect(s.fighters[1].hp).toBe(hp);
    expect(s.projectiles.length).toBe(0);
  });

  it('C4 strikes where the opponent stood when pressed, and can be dodged', () => {
    const hit = run(run(duel('sidequest', 'standard', 250), 1, SP), 80);
    expect(hit.fighters[1].hp).toBeLessThan(getCharacterStats('standard').maxHp);
    // The opponent walks away right after the press: the blast misses.
    let s = run(duel('sidequest', 'standard', 250), 1, SP);
    s = run(s, 60, NONE, inp({ right: true }));
    expect(s.fighters[1].hp).toBe(getCharacterStats('standard').maxHp);
  });

  it('YC Funding rains on the opponent', () => {
    const s = run(run(duel('pioneer', 'sidequest', 300), 1, ALT), 70);
    expect(s.fighters[1].hp).toBeLessThan(getCharacterStats('sidequest').maxHp);
  });

  it('IAMTHEMUSIC erases an incoming projectile', () => {
    // Pioneer (right, facing left) fires; Side Quest strums as it arrives.
    let s = duel('sidequest', 'pioneer', 260);
    s = run(s, 1, NONE, SP);
    let erased = false;
    for (let i = 0; i < 40; i++) {
      const close = s.projectiles.some((p) => Math.abs(p.x - s.fighters[0].x) < 230);
      s = step(s, [close && s.fighters[0].state !== 'attack' ? ALT : NONE, NONE]);
      if (s.events.some((e) => e.type === 'projectileGone')) erased = true;
    }
    expect(erased).toBe(true);
    expect(s.fighters[0].hp).toBe(getCharacterStats('sidequest').maxHp);
  });

  it('specials stay deterministic', () => {
    const play = () => {
      let s = duel('pioneer', 'sidequest', 300);
      for (let i = 0; i < 400; i++)
        s = step(s, [i % 50 === 0 ? (i % 100 ? ALT : SP) : NONE, i % 70 === 0 ? SP : NONE]);
      return JSON.stringify(s);
    };
    expect(play()).toBe(play());
  });
});
