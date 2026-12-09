import base from './data/base.json';
import standard from './data/characters/standard.json';
import sidequest from './data/characters/sidequest.json';
import pioneer from './data/characters/pioneer.json';
import type { CharacterStats, MoveData, MovementStats } from './types';

/**
 * Character registry: base.json, extended by data/characters/<id>.json
 * (only the values a character lists change; its moves add to or replace base moves).
 */

export const CHARACTER_IDS = ['standard', 'sidequest', 'pioneer'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

/** The special slots: the special button, and ↓ + special. */
export const SPECIAL_IDS = ['special1', 'special2'] as const;

function readMoves(raw: Record<string, unknown> | undefined): Record<string, MoveData> {
  const out: Record<string, MoveData> = {};
  for (const [id, m] of Object.entries(raw ?? {})) {
    if (id.startsWith('_') || !m || typeof m !== 'object') continue;
    out[id] = m as MoveData;
  }
  return out;
}

interface CharacterFile {
  maxHp?: number;
  movement?: Partial<MovementStats>;
  moves?: Record<string, unknown>;
}

const FILES: Record<string, CharacterFile> = { standard, sidequest, pioneer } as Record<
  string,
  CharacterFile
>;

const BASE_STATS: Omit<CharacterStats, 'id'> = {
  maxHp: base.maxHp,
  movement: base.movement,
  body: base.body,
  moves: readMoves(base.moves),
  combat: base.combat,
};

function build(id: string): CharacterStats {
  const file = FILES[id];
  if (!file) return { id, ...BASE_STATS };
  return {
    id,
    maxHp: file.maxHp ?? BASE_STATS.maxHp,
    movement: { ...BASE_STATS.movement, ...file.movement },
    body: BASE_STATS.body,
    moves: { ...BASE_STATS.moves, ...readMoves(file.moves) },
    combat: BASE_STATS.combat,
  };
}

const cache = new Map<string, CharacterStats>();

export function isCharacterId(id: unknown): id is CharacterId {
  return typeof id === 'string' && (CHARACTER_IDS as readonly string[]).includes(id);
}

/** Never throws: unknown ids fall back to base stats so a bad value can't crash a match. */
export function getCharacterStats(id: string): CharacterStats {
  let stats = cache.get(id);
  if (!stats) {
    stats = build(id);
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
