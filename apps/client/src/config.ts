/** Client-only settings. Gameplay numbers live in the engine's data files, not here. */

export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 540;

const params = new URLSearchParams(window.location.search);
/** `?debug=1` shows bodies, fighter state, and FPS. */
export const DEBUG = params.get('debug') === '1';

/** `?scene=Fight` jumps straight to a scene (dev shortcut). */
export const START_SCENE = params.get('scene');

export const FONT = '"Courier New", Courier, monospace';
