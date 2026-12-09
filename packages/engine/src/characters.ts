import base from './data/base.json';
import type { CharacterStats, MoveData } from './types';

/**
 * Character registry. For now every character uses base.json.
 * Step 4 adds data/characters/{standard,sidequest,pioneer}.json that extend base.
 */

export const CHARACTER_IDS = ['standard', 'sidequest', 'pioneer'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

function readMoves(raw: Record<string, unknown>): Record<string, MoveData> {
  const out: Record<string, MoveData> = {};
  for (const [id, m] of Object.entries(raw)) {
    if (id.startsWith('_') || !m || typeof m !== 'object') continue;
    out[id] = m as MoveData;
  }
  return out;
}

const BASE_STATS: Omit<CharacterStats, 'id'> = {
  maxHp: base.maxHp,
  movement: base.movement,
  body: base.body,
  moves: readMoves(base.moves),
  combat: base.combat,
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

export function getMove(characterId: string, moveId: string | null): MoveData | null {
  if (!moveId) return null;
  return getCharacterStats(characterId).moves[moveId] ?? null;
}

export function moveTotalTicks(m: MoveData): number {
  return m.startup + m.active + m.recovery;
}
