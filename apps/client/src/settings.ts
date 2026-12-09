/** Player settings kept in localStorage (options menu + name entry). */
export type Frequency = 'low' | 'normal' | 'high';

export interface Settings {
  powerups: boolean;
  frequency: Frequency;
  playerName: string;
  /** Demo mode: a small "scan to play" QR in a corner during fights. */
  fightQr: boolean;
}

const KEY = 'threeLives.settings';
const DEFAULTS: Settings = { powerups: true, frequency: 'normal', playerName: '', fightQr: false };
export const NAME_MAX = 10;

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    return {
      powerups: raw.powerups !== false,
      frequency: raw.frequency === 'low' || raw.frequency === 'high' ? raw.frequency : 'normal',
      fightQr: raw.fightQr === true,
      playerName: typeof raw.playerName === 'string' ? raw.playerName.slice(0, NAME_MAX) : '',
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(patch: Partial<Settings>): Settings {
  const next = { ...loadSettings(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

/** What the HUD shows for the human player. */
export function displayName(): string {
  return loadSettings().playerName.trim().toUpperCase() || 'YOU';
}
