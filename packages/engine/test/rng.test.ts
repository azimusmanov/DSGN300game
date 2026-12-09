import { describe, expect, it } from 'vitest';
import { nextInt, nextRandom } from '../src/rng';

describe('seeded rng', () => {
  it('same seed gives the same sequence, values in [0, 1)', () => {
    const seq = (seed: number) => {
      const out: number[] = [];
      let st = seed;
      for (let i = 0; i < 50; i++) {
        const r = nextRandom(st);
        out.push(r.value);
        st = r.rngState;
      }
      return out;
    };
    expect(seq(42)).toEqual(seq(42));
    expect(seq(42)).not.toEqual(seq(43));
    for (const v of seq(7)) expect(v >= 0 && v < 1).toBe(true);
  });

  it('nextInt stays within bounds', () => {
    let st = 1;
    for (let i = 0; i < 200; i++) {
      const r = nextInt(st, 3, 5);
      expect(r.value).toBeGreaterThanOrEqual(3);
      expect(r.value).toBeLessThanOrEqual(5);
      st = r.rngState;
    }
  });
});
