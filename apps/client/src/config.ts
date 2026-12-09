/** Client-only settings. Gameplay numbers live in the engine's data files, not here. */

export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 540;

const params = new URLSearchParams(window.location.search);
/** `?debug=1` shows bodies, fighter state, and FPS. */
export const DEBUG = params.get('debug') === '1';

/** `?scene=Fight` jumps straight to a scene (dev shortcut). */
export const START_SCENE = params.get('scene');
/** `?stage=office` picks the stage when jumping straight to the fight (dev shortcut). */
export const DEV_STAGE = params.get('stage');

/** UI / HUD text. */
export const FONT = '"VCR OSD Mono", "Courier New", Courier, monospace';
/** Big titles and announcer: Press Start 2P (OFL, pixel font). */
export const TITLE_FONT = '"Press Start 2P", "VCR OSD Mono", "Courier New", monospace';
/** Press Start 2P is about twice as wide as the old title font: title sizes are scaled by this. */
export const TITLE_SCALE = 0.6;
/** Picture font: each letter is an object (F = fish, X = xylophone...). Decorative only. */
export const ICON_FONT = '"Orions Objects", sans-serif';

/** Dev / benchmark shortcuts for `?scene=Fight`: `&mode=cpuVsCpu&p1=pioneer&p2=sidequest`. */
export const DEV_MODE = params.get('mode');
export const DEV_P1 = params.get('p1');
export const DEV_P2 = params.get('p2');
/** `&quick=1`: one round, fighters start at low HP (to preview the win screen fast). */
export const DEV_QUICK = params.get('quick') === '1';
/** `&quick=lose`: one round, you start at 1 HP vs an active CPU (to preview the lose screen). */
export const DEV_QUICK_LOSE = params.get('quick') === 'lose';
