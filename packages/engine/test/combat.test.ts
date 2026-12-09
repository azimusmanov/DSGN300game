import { describe, expect, it } from 'vitest';
import base from '../src/data/base.json';
import { createMatch, step } from '../src/step';
import type { InputFrame, MatchState } from '../src/types';
import { inp, NONE, run } from './helpers';

const { punch, kick, sweep } = base.moves;
const c = base.combat;

/** Two fighters standing `gap` px apart (feet to feet), mid-stage, fight phase. */
function faceOff(gap = 60): MatchState {
  const s = createMatch({ p1: 'standard', p2: 'pioneer', skipIntro: true });
  s.fighters[0].x = 400;
  s.fighters[1].x = 400 + gap;
  return step(s, [NONE, NONE]); // settle facing
}

/** Press a button for one tick, then let `ticks` pass with P2 doing `p2`. */
function press(s: MatchState, p1: Partial<InputFrame>, ticks = 30, p2: InputFrame = NONE) {
  let cur = step(s, [inp(p1), p2]);
  for (let i = 0; i < ticks; i++) cur = step(cur, [NONE, p2]);
  return cur;
}

describe('attacks', () => {
  it('punch in range deals damage and causes hitstun', () => {
    let s = faceOff(60);
    s = step(s, [inp({ punch: true }), NONE]);
    expect(s.fighters[0].state).toBe('attack');
    let sawHitstun = false;
    for (let i = 0; i < 20; i++) {
      s = step(s, [NONE, NONE]);
      if (s.fighters[1].state === 'hitstun') sawHitstun = true;
    }
    expect(sawHitstun).toBe(true);
    expect(s.fighters[1].hp).toBe(base.maxHp - punch.damage);
  });

  it('one attack only hits once', () => {
    const s = press(faceOff(60), { kick: true }, 40);
    expect(s.fighters[1].hp).toBe(base.maxHp - kick.damage);
  });

  it('whiffs when out of range', () => {
    const s = press(faceOff(200), { punch: true });
    expect(s.fighters[1].hp).toBe(base.maxHp);
  });

  it('holding the button does not repeat the attack (press, not hold)', () => {
    const s = run(faceOff(60), 60, inp({ punch: true }));
    expect(s.fighters[1].hp).toBe(base.maxHp - punch.damage);
  });

  it('attack ends after startup + active + recovery and control returns', () => {
    let s = step(faceOff(300), [inp({ punch: true }), NONE]);
    const total = punch.startup + punch.active + punch.recovery;
    s = run(s, total - 1);
    expect(s.fighters[0].state).toBe('attack');
    s = run(s, 1);
    expect(s.fighters[0].state).toBe('idle');
  });

  it('kick knocks the opponent back', () => {
    const before = faceOff(60);
    const s = press(before, { kick: true }, 30);
    expect(s.fighters[1].x).toBeGreaterThan(before.fighters[1].x + 10);
  });

  it('hits freeze the game for a few ticks (hit-pause)', () => {
    let s = faceOff(60);
    s = step(s, [inp({ punch: true }), NONE]);
    while (s.hitstop === 0) s = step(s, [NONE, NONE]);
    const frozen = JSON.stringify(s.fighters);
    s = step(s, [NONE, NONE]);
    expect(JSON.stringify(s.fighters)).toBe(JSON.stringify(JSON.parse(frozen)));
  });

  it('simultaneous attacks trade', () => {
    let s = faceOff(60);
    s = step(s, [inp({ punch: true }), inp({ punch: true })]);
    s = run(s, 30);
    expect(s.fighters[0].hp).toBe(s.fighters[0].maxHp - punch.damage);
    expect(s.fighters[1].hp).toBe(s.fighters[1].maxHp - punch.damage);
  });
});

describe('blocking', () => {
  it('holding down blocks: only chip damage, no hitstun', () => {
    const guard = inp({ down: true });
    let s = run(faceOff(60), 2, NONE, guard);
    s = step(s, [inp({ kick: true }), guard]);
    let sawHitstun = false;
    for (let i = 0; i < 30; i++) {
      s = step(s, [NONE, guard]);
      if (s.fighters[1].state === 'hitstun') sawHitstun = true;
    }
    expect(sawHitstun).toBe(false);
    expect(s.fighters[1].hp).toBe(
      base.maxHp - Math.max(1, Math.round(kick.damage * c.chipDamageRatio)),
    );
  });
});

describe('knockdown and getup', () => {
  it('sweep (down + kick) knocks down; getup is invulnerable', () => {
    let s = faceOff(60);
    s = step(s, [inp({ down: true }), NONE]);
    s = step(s, [inp({ down: true, kick: true }), NONE]);
    expect(s.fighters[0].move).toBe('sweep');
    let sawKnockdown = false;
    let sawGetup = false;
    for (let i = 0; i < 200; i++) {
      s = step(s, [NONE, NONE]);
      const f = s.fighters[1];
      if (f.state === 'knockdown') sawKnockdown = true;
      if (f.state === 'getup') {
        sawGetup = true;
        expect(f.invuln).toBeGreaterThan(0);
      }
    }
    expect(sawKnockdown && sawGetup).toBe(true);
    expect(s.fighters[1].hp).toBe(base.maxHp - sweep.damage);
    expect(s.fighters[1].state).toBe('idle');
  });

  it('a knocked-down fighter cannot be hit', () => {
    const s = faceOff(60);
    s.fighters[1].state = 'knockdown';
    s.fighters[1].stun = 100;
    const after = press(s, { punch: true });
    expect(after.fighters[1].hp).toBe(base.maxHp);
  });
});

describe('rounds and match', () => {
  it('starts with an intro where buttons do nothing, then FIGHT', () => {
    let s = createMatch({ p1: 'standard', p2: 'pioneer' });
    expect(s.phase).toBe('intro');
    s = run(s, 30, inp({ right: true }));
    expect(s.fighters[0].x).toBe(s.stage.spawnX[0]);
    s = run(s, s.rules.introTicks);
    expect(s.phase).toBe('fight');
  });

  it('KO ends the round, the winner scores, and the next round resets', () => {
    let s = faceOff(60);
    s.fighters[1].hp = 3;
    s = press(s, { punch: true }, 20);
    expect(s.fighters[1].state).toBe('ko');
    expect(s.phase).toBe('roundEnd');
    expect(s.wins).toEqual([1, 0]);
    s = run(s, s.rules.roundEndTicks + 5);
    expect(s.phase).toBe('intro');
    expect(s.round).toBe(2);
    expect(s.fighters[1].hp).toBe(base.maxHp);
    expect(s.fighters[0].x).toBe(s.stage.spawnX[0]);
  });

  it('best of 3: two round wins ends the match', () => {
    let s = faceOff(60);
    s.wins = [1, 0];
    s.fighters[1].hp = 1;
    s = press(s, { punch: true }, 20);
    expect(s.matchWinner).toBe(0);
    s = run(s, s.rules.roundEndTicks + 5);
    expect(s.phase).toBe('matchEnd');
    expect(s.fighters[0].state).toBe('victory');
  });

  it('timeout: higher HP % wins', () => {
    let s = faceOff(300);
    s.fighters[0].hp = 40;
    s.timer = 3;
    s = run(s, 5);
    expect(s.phase).toBe('roundEnd');
    expect(s.roundWinner).toBe(1);
  });

  it('timeout with equal HP is a draw and nobody scores', () => {
    let s = faceOff(300);
    s.timer = 2;
    s = run(s, 5);
    expect(s.roundWinner).toBe('draw');
    expect(s.wins).toEqual([0, 0]);
  });

  it('a full scripted match is deterministic', () => {
    const play = () => {
      let s = createMatch({ p1: 'standard', p2: 'sidequest' });
      for (let i = 0; i < 4000; i++) {
        // Scripted "players" that walk toward each other and mash.
        const toB = s.fighters[1].x > s.fighters[0].x;
        const a = inp({
          right: toB && i % 50 < 30,
          left: !toB && i % 50 < 30,
          punch: i % 9 === 0,
          kick: i % 31 === 0,
          up: i % 97 === 0,
        });
        const b = inp({
          left: toB && i % 40 < 15,
          right: !toB && i % 40 < 15,
          down: i % 70 > 60,
          kick: i % 13 === 0,
        });
        s = step(s, [a, b]);
      }
      return s;
    };
    const first = play();
    expect(JSON.stringify(first)).toBe(JSON.stringify(play()));
    expect(first.wins[0] + first.wins[1]).toBeGreaterThan(0); // the script actually fights
  });
});

describe('chains and the 3-hit combo cap', () => {
  /** Press `button` each time P1's current attack has connected and is in recovery. */
  function chain(buttons: Partial<InputFrame>[], ticks = 120) {
    let s = faceOff(60);
    s = step(s, [inp(buttons[0]), NONE]);
    let idx = 1;
    let prevPressed = true;
    const hitsSeen: number[] = [];
    for (let i = 0; i < ticks; i++) {
      const f = s.fighters[0];
      const move = f.move ? (base.moves as unknown as Record<string, typeof punch>)[f.move] : null;
      const canChain =
        f.state === 'attack' && f.moveHit && !!move && f.stateFrame >= move.startup + move.active;
      // Alternate press/release so each press is a fresh edge.
      const doPress: boolean = canChain && idx < buttons.length && !prevPressed;
      s = step(s, [doPress ? inp(buttons[idx]) : NONE, NONE]);
      if (doPress) idx++;
      prevPressed = doPress;
      for (const e of s.events) if (e.type === 'hit') hitsSeen.push(e.combo);
    }
    return { s, hitsSeen };
  }

  it('a connected punch can be cancelled into another attack', () => {
    const { hitsSeen } = chain([{ punch: true }, { kick: true }]);
    expect(hitsSeen).toEqual([1, 2]);
  });

  it('the 3rd hit in a row always knocks down, so combos stop at 3', () => {
    const { s, hitsSeen } = chain([
      { punch: true },
      { punch: true },
      { punch: true },
      { punch: true },
    ]);
    expect(hitsSeen).toEqual([1, 2, 3]);
    expect(s.fighters[1].hp).toBe(base.maxHp - 3 * punch.damage);
  });

  it('whiffed attacks cannot be cancelled', () => {
    let s = step(faceOff(300), [inp({ punch: true }), NONE]);
    s = run(s, punch.startup + punch.active + 1);
    s = step(s, [inp({ kick: true }), NONE]);
    expect(s.fighters[0].move).toBe('punch');
  });

  it('the combo counter resets once the defender recovers', () => {
    let s = faceOff(60);
    s = press(s, { punch: true }, 40); // hit, then the defender fully recovers
    s.fighters[1].x = s.fighters[0].x + 60;
    s = step(s, [NONE, NONE]);
    let combo = 0;
    s = step(s, [inp({ punch: true }), NONE]);
    for (let i = 0; i < 20; i++) {
      s = step(s, [NONE, NONE]);
      for (const e of s.events) if (e.type === 'hit') combo = e.combo;
    }
    expect(combo).toBe(1);
  });
});
