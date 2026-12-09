/**
 * Placeholder looks for each life until sprite sheets exist (step 8).
 * Red = Standard Plan, cyan = Side Quest, black/white = Career Pioneer.
 */
export interface CharacterLook {
  name: string;
  short: string;
  fill: number;
  stroke: number;
  text: string;
}

export const CHARACTER_LOOKS: Record<string, CharacterLook> = {
  standard: {
    name: 'THE STANDARD PLAN',
    short: 'STANDARD',
    fill: 0xd7263d,
    stroke: 0xffffff,
    text: '#ffffff',
  },
  sidequest: {
    name: 'THE SIDE QUEST',
    short: 'SIDE QUEST',
    fill: 0x2ec4d6,
    stroke: 0x0b3d45,
    text: '#0b2027',
  },
  pioneer: {
    name: 'THE CAREER PIONEER',
    short: 'PIONEER',
    fill: 0x111111,
    stroke: 0xffffff,
    text: '#ffffff',
  },
};

const UNKNOWN: CharacterLook = {
  name: '???',
  short: '???',
  fill: 0x888888,
  stroke: 0xffffff,
  text: '#ffffff',
};

export function lookFor(characterId: string): CharacterLook {
  return CHARACTER_LOOKS[characterId] ?? UNKNOWN;
}
