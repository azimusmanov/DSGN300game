import Phaser from 'phaser';
import type { InputFrame } from '@three-lives/engine';
import { INPUT_KEYS, NEUTRAL_INPUT } from '@three-lives/engine';
import { padHost } from '../net/pad';
import { touch } from './touch';

const K = Phaser.Input.Keyboard.KeyCodes;

/** Every action can have several keys (e.g. Numpad 1 OR J for P2 punch). */
export type KeyBindings = Record<keyof InputFrame, number[]>;

/**
 * One human player (vs the bot). Both hands work: WASD + F/G/H/R, or
 * arrows + J/K/L/; (and numpad 1/2/3/0). Two-player local can come back by
 * splitting these into two binding sets; the engine already supports it.
 */
export const PLAYER_KEYS: KeyBindings = {
  left: [K.A, K.LEFT],
  right: [K.D, K.RIGHT],
  up: [K.W, K.UP, K.SPACE, K.INSERT], // INSERT = gamepad A (input/gamepad.ts)
  down: [K.S, K.DOWN],
  punch: [K.F, K.J, K.NUMPAD_ONE],
  kick: [K.G, K.K, K.NUMPAD_TWO],
  special1: [K.H, K.L, K.NUMPAD_THREE],
  special2: [K.R, K.SEMICOLON, K.SEMICOLON_FIREFOX, K.NUMPAD_ZERO],
};

/**
 * Turns held keys into an InputFrame. This is one of several input sources
 * (bot.ts and network.ts will be the others); the engine can't tell them apart.
 */
export class KeyboardInput {
  private keys: Record<keyof InputFrame, Phaser.Input.Keyboard.Key[]>;

  constructor(scene: Phaser.Scene, bindings: KeyBindings) {
    const kb = scene.input.keyboard;
    const keys = {} as Record<keyof InputFrame, Phaser.Input.Keyboard.Key[]>;
    for (const action of INPUT_KEYS) {
      // addKey with capture=true stops arrows/space from scrolling the page.
      keys[action] = kb ? bindings[action].map((code) => kb.addKey(code, true)) : [];
    }
    this.keys = keys;
  }

  read(): InputFrame {
    const frame = { ...NEUTRAL_INPUT };
    for (const action of INPUT_KEYS) {
      frame[action] = this.keys[action].some((k) => k.isDown);
    }
    padHost.apply(frame); // phone controller buttons (net/pad.ts)
    touch.apply(frame); // on-screen touch controls (input/touch.ts)
    return frame;
  }
}
