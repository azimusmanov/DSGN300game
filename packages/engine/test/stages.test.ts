import { describe, expect, it } from 'vitest';
import { getStage, STAGE_IDS } from '../src/stages';
import { createMatch, step } from '../src/step';
import { inp, NONE } from './helpers';

describe('stages', () => {
  it('every stage loads and a match runs on it', () => {
    for (const id of STAGE_IDS) {
      let s = createMatch({ p1: 'standard', p2: 'pioneer', stageId: id, skipIntro: true });
      expect(s.stage.id).toBe(id);
      for (let i = 0; i < 300; i++) s = step(s, [inp({ right: true, up: i % 40 === 0 }), NONE]);
      expect(s.fighters[0].y).toBeLessThanOrEqual(s.stage.groundY);
    }
  });

  it('layouts differ per stage', () => {
    expect(getStage('office').platforms).toHaveLength(0);
    expect(getStage('show').platforms).toHaveLength(4);
    expect(getStage('stoop').platforms).toHaveLength(2);
    expect(getStage('deathrace').platforms).toHaveLength(3);
    expect(getStage('odyssey').platforms).toHaveLength(3);
    expect(getStage('suburb').platforms).toHaveLength(2);
    expect(getStage('subway').platforms).toHaveLength(3);
  });

  it('unknown stage ids fall back to the default', () => {
    expect(getStage('nope').id).toBe('odyssey');
    expect(createMatch({ p1: 'standard', p2: 'pioneer', stageId: 'nope' }).stage.id).toBe(
      'odyssey',
    );
  });

  it('every platform can be reached and stood on', () => {
    // Drop a fighter from above each platform's center: it must land on it.
    for (const id of STAGE_IDS) {
      for (const p of getStage(id).platforms) {
        let s = createMatch({ p1: 'standard', p2: 'pioneer', stageId: id, skipIntro: true });
        s.fighters[0].x = p.x + p.w / 2;
        s.fighters[0].y = p.y - 60;
        s.fighters[1].x = p.x + p.w / 2 > 480 ? 30 : 930;
        for (let i = 0; i < 120 && !(i > 0 && s.fighters[0].grounded); i++)
          s = step(s, [NONE, NONE]);
        expect(s.fighters[0].y).toBe(p.y);
        // ...and reachable: from ground or a lower platform within single + double jump (~160px).
        const below = [s.stage.groundY, ...getStage(id).platforms.map((q) => q.y)].filter(
          (y) => y > p.y,
        );
        expect(Math.min(...below.map((y) => y - p.y))).toBeLessThan(145);
      }
    }
  });
});
