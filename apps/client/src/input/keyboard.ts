import Phaser from 'phaser';
import type { InputFrame } from '@three-lives/engine';
import { INPUT_KEYS, NEUTRAL_INPUT } from '@three-lives/engine';

const K = Phaser.Input.Keyboard.KeyCodes;

/** Every action can have several keys (e.g. Numpad 1 OR J for P2 punch). */
export type KeyBindings = Record<keyof InputFrame, number[]>;

export const P1_KEYS: KeyBindings = {
  left: [K.A],
  right: [K.D],
  up: [K.W],
  down: [K.S],
  punch: [K.F],
  kick: [K.G],
  special1: [K.H],
  special2: [K.R],
};

export const P2_KEYS: KeyBindings = {
  left: [K.LEFT],
  right: [K.RIGHT],
  up: [K.UP],
  down: [K.DOWN],
  // Numpad, plus J/K/L/; as a fallback for laptops without a numpad.
  punch: [K.NUMPAD_ONE, K.J],
  kick: [K.NUMPAD_TWO, K.K],
  special1: [K.NUMPAD_THREE, K.L],
  special2: [K.NUMPAD_ZERO, K.SEMICOLON, K.SEMICOLON_FIREFOX],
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
    return frame;
  }
}
