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
    tagline: 'Corporate job. House. Family. A briefcase full of benefits.',
    gauge: 'RESOURCES',
    winLine: 'Stability wins. For now.',
    fill: 0xd7263d,
    stroke: 0xffffff,
    text: '#ffffff',
    css: '#ff4f64',
  },
  sidequest: {
    name: 'THE SIDE QUEST',
    short: 'SIDE QUEST',
    tagline: 'DJ AzAz on tour. Arctic adventures. Fishing boats.',
    gauge: 'I LIKE IT',
    winLine: 'Joy wins. The bills can wait.',
    fill: 0x2ec4d6,
    stroke: 0x0b3d45,
    text: '#0b2027',
    css: '#4fe3f5',
  },
  pioneer: {
    name: 'THE CAREER PIONEER',
    short: 'PIONEER',
    tagline: 'SF founder. Builds an OS. Sleep is a feature request.',
    gauge: 'CONFIDENCE',
    winLine: 'Ambition wins. Ship it.',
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
