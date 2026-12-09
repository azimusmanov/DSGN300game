/**
 * Seeded deterministic RNG (mulberry32). The RNG state lives inside
 * MatchState, so replaying the same inputs always gives the same match.
 */

export function nextRandom(rngState: number): { value: number; rngState: number } {
  const s = (rngState + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, rngState: s };
}

/** Integer in [min, max] inclusive. */
export function nextInt(
  rngState: number,
  min: number,
  max: number,
): { value: number; rngState: number } {
  const r = nextRandom(rngState);
  return { value: min + Math.floor(r.value * (max - min + 1)), rngState: r.rngState };
}
