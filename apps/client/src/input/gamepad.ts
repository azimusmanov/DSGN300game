/**
 * Gamepad support (Xbox / PlayStation, browser Gamepad API, "standard" mapping).
 *
 * The pad is turned into the same key presses the keyboard makes (synthetic keydown/keyup on
 * the page), so fights, menus, and the pause menu all work with it and no scene needs to know.
 *   D-pad / left stick: arrows (move, up = jump, down = block/crouch; menu navigation)
 *   A / Cross: confirm (Enter) + jump      X / Square: punch     Y / Triangle: kick
 *   B / Circle: special 1                  RB / RT: special 2    LB / LT: block (down)
 *   Start / Options: pause menu (Esc)
 */

interface PadKey {
  key: string;
  code: string;
  keyCode: number;
}
const KEYS: Record<string, PadKey> = {
  left: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  up: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  right: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  down: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  enter: { key: 'Enter', code: 'Enter', keyCode: 13 },
  jump: { key: 'Insert', code: 'Insert', keyCode: 45 }, // gamepad-only jump key (bound in PLAYER_KEYS)
  punch: { key: 'j', code: 'KeyJ', keyCode: 74 },
  kick: { key: 'k', code: 'KeyK', keyCode: 75 },
  special1: { key: 'l', code: 'KeyL', keyCode: 76 },
  special2: { key: 'r', code: 'KeyR', keyCode: 82 },
  pause: { key: 'Escape', code: 'Escape', keyCode: 27 },
};

const DEAD = 0.5;
const held = new Set<string>();

function send(name: string, down: boolean): void {
  const k = KEYS[name];
  document.body.dispatchEvent(
    new KeyboardEvent(down ? 'keydown' : 'keyup', {
      key: k.key,
      code: k.code,
      keyCode: k.keyCode,
      which: k.keyCode,
      bubbles: true,
      cancelable: true,
    }),
  );
}

function wanted(p: Gamepad): Set<string> {
  const b = (i: number) => !!p.buttons[i]?.pressed || (p.buttons[i]?.value ?? 0) > 0.5;
  const ax = p.axes[0] ?? 0;
  const ay = p.axes[1] ?? 0;
  const out = new Set<string>();
  if (b(14) || ax < -DEAD) out.add('left');
  if (b(15) || ax > DEAD) out.add('right');
  if (b(12) || ay < -DEAD) out.add('up');
  if (b(13) || ay > DEAD || b(4) || b(6)) out.add('down');
  if (b(0)) out.add('enter').add('jump');
  if (b(2)) out.add('punch');
  if (b(3)) out.add('kick');
  if (b(1)) out.add('special1');
  if (b(5) || b(7)) out.add('special2');
  if (b(9)) out.add('pause');
  return out;
}

function poll(): void {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const now = new Set<string>();
  for (const p of pads) if (p && p.connected) for (const n of wanted(p)) now.add(n);
  for (const n of held) if (!now.has(n)) send(n, false);
  for (const n of now) if (!held.has(n)) send(n, true);
  held.clear();
  for (const n of now) held.add(n);
  requestAnimationFrame(poll);
}

let started = false;
export function startGamepad(): void {
  if (started || typeof navigator === 'undefined' || !navigator.getGamepads) return;
  started = true;
  requestAnimationFrame(poll);
}
