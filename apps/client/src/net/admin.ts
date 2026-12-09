import { serverUrl } from './online';

/** Read-only admin stats from the server (GET /admin/matches). */
export interface AdminPlayer {
  name: string;
  char: string;
}
export interface AdminMatch {
  id: string;
  kind: 'quick' | 'private';
  stage: string;
  players: (AdminPlayer | null)[];
  seconds: number;
  live: {
    round: number;
    wins: number[];
    hp: number[];
    maxHp: number[];
    timer: number;
    phase: string;
  } | null;
}
export interface AdminStats {
  at: number;
  matches: AdminMatch[];
  lobby: { waiting: number; cpu: number; inQuick: number };
  privateRooms: number;
}

export function adminUrl(): string {
  return serverUrl().replace(/^ws/, 'http').replace(/\/$/, '') + '/admin/matches';
}

export async function fetchAdmin(): Promise<AdminStats | null> {
  try {
    const r = await fetch(adminUrl(), { cache: 'no-store' });
    return r.ok ? ((await r.json()) as AdminStats) : null;
  } catch {
    return null;
  }
}

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
