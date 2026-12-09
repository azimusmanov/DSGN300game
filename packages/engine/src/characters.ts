import base from './data/base.json';
import type { CharacterStats } from './types';

/**
 * Character registry. For now every character uses base.json.
 * Step 4 adds data/characters/{standard,sidequest,pioneer}.json that extend base.
 */

export const CHARACTER_IDS = ['standard', 'sidequest', 'pioneer'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

const BASE_STATS: Omit<CharacterStats, 'id'> = {
  maxHp: base.maxHp,
  movement: base.movement,
  body: base.body,
};

const cache = new Map<string, CharacterStats>();

export function isCharacterId(id: unknown): id is CharacterId {
  return typeof id === 'string' && (CHARACTER_IDS as readonly string[]).includes(id);
}

/** Never throws: unknown ids fall back to base stats so a bad value can't crash a match. */
export function getCharacterStats(id: string): CharacterStats {
  let stats = cache.get(id);
  if (!stats) {
    stats = { id, ...BASE_STATS };
    cache.set(id, stats);
  }
  return stats;
}
