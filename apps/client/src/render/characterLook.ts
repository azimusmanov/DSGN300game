/**
 * Presentation-only info per life: names, colors, HUD gauge label, win line.
 * (Balance numbers never go here; they live in the engine's data files.)
 * Colors are the placeholder looks until sprite sheets exist:
 * red = Standard Plan, cyan = Side Quest, black/white = Career Pioneer.
 */
export interface CharacterLook {
  name: string;
  short: string;
  tagline: string;
  /** One-line play style for the character-select stat card. */
  role?: string;
  /** Odyssey-plan gauge shown as flavor on the HP bar. */
  gauge: string;
  winLine: string;
  fill: number;
  stroke: number;
  text: string;
  css: string;
}

export const CHARACTER_LOOKS: Record<string, CharacterLook> = {
  standard: {
    name: 'THE STANDARD PLAN',
    short: 'STANDARD',
    role: 'Balanced, a bit tankier',
    tagline: 'SWE job. Starts a family. Works out sometimes. Nothing too crazy.',
    gauge: 'RESOURCES',
    winLine: 'Balance wins. For now.',
    fill: 0xd7263d,
    stroke: 0xffffff,
    text: '#ffffff',
    css: '#ff4f64',
  },
  sidequest: {
    name: 'THE SIDE QUEST',
    short: 'SIDE QUEST',
    role: 'Mobile, lighter',
    tagline: 'Rapper. Chiller. Wants to drive a train or a boat.',
    gauge: 'I LIKE IT',
    winLine: 'Vibes win. The bills can wait.',
    fill: 0x2ec4d6,
    stroke: 0x0b3d45,
    text: '#0b2027',
    css: '#4fe3f5',
  },
  pioneer: {
    name: 'THE CAREER PIONEER',
    short: 'PIONEER',
    role: 'Zoner',
    tagline: 'Cracked at CompE. Went corporate. Suit, shiny watch.',
    gauge: 'CONFIDENCE',
    winLine: 'The grind wins. Ship it.',
    fill: 0x111111,
    stroke: 0xffffff,
    text: '#ffffff',
    css: '#e6e6e6',
  },
};

export const DRAW_LINE = 'Nobody wins. Coherence remains elusive.';

const UNKNOWN: CharacterLook = {
  name: '???',
  short: '???',
  tagline: '',
  gauge: 'COHERENCE',
  winLine: 'Something wins.',
  fill: 0x888888,
  stroke: 0xffffff,
  text: '#ffffff',
  css: '#cccccc',
};

export function lookFor(characterId: string): CharacterLook {
  return CHARACTER_LOOKS[characterId] ?? UNKNOWN;
}
