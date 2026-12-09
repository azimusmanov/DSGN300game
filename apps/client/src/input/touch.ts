import { getMove, INPUT_KEYS, type InputFrame } from '@three-lives/engine';

/**
 * Touchscreen play (phones and tablets opening the game itself, e.g. from the JOIN GAME QR).
 *
 * A DOM layer over the canvas, shown only on touch devices (or with ?touch=1 for testing):
 *   - menu mode: a d-pad plus OK / BACK. They send the same key presses the keyboard makes
 *     (synthetic keydown/keyup, like the gamepad), so every menu works with no scene changes.
 *   - keyboard mode (name entry): an on-screen A–Z / 0–9 keyboard.
 *   - fight mode: the /pad controller's joystick and move-named buttons. Their bits merge into
 *     KeyboardInput.read() (like the phone controller), plus a PAUSE button (Esc).
 * Every pointer is hit-tested on each move, so thumbs can slide between buttons and hold several.
 */

export type TouchMode = 'menu' | 'keyboard' | 'fight';

const BIT: Record<string, number> = {};
INPUT_KEYS.forEach((k, i) => (BIT[k] = 1 << i));

const KEYS: Record<string, [string, string, number]> = {
  left: ['ArrowLeft', 'ArrowLeft', 37],
  up: ['ArrowUp', 'ArrowUp', 38],
  right: ['ArrowRight', 'ArrowRight', 39],
  down: ['ArrowDown', 'ArrowDown', 40],
  enter: ['Enter', 'Enter', 13],
  esc: ['Escape', 'Escape', 27],
  back: ['Backspace', 'Backspace', 8],
  space: [' ', 'Space', 32],
};

function keyEvent(type: 'keydown' | 'keyup', name: string): void {
  let k = KEYS[name];
  if (!k) {
    const ch = name.toUpperCase();
    k = [ch.toLowerCase(), /\d/.test(ch) ? `Digit${ch}` : `Key${ch}`, ch.charCodeAt(0)];
  }
  document.body.dispatchEvent(
    new KeyboardEvent(type, {
      key: k[0],
      code: k[1],
      keyCode: k[2],
      which: k[2],
      bubbles: true,
      cancelable: true,
    }),
  );
}

export function isTouchDevice(): boolean {
  const q = new URLSearchParams(location.search).get('touch');
  if (q === '1') return true;
  if (q === '0') return false;
  return matchMedia('(pointer: coarse)').matches;
}

const CSS = `
html.touch, html.touch body { touch-action: none; overscroll-behavior: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
#touch { position: fixed; inset: 0; pointer-events: none; z-index: 20; font-family: 'VCR OSD Mono', ui-monospace, monospace; color: #fff3d6;
  padding: max(8px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left)); box-sizing: border-box; }
#touch .layer { position: absolute; inset: inherit; display: none; }
#touch[data-mode=menu] .menu, #touch[data-mode=fight] .fight, #touch[data-mode=keyboard] .kbd { display: block; }
#touch .t { pointer-events: auto; position: absolute; display: flex; align-items: center; justify-content: center; text-align: center;
  background: rgba(26,15,54,.72); border: 3px solid #4e2a84; box-shadow: 0 4px 0 rgba(42,21,80,.85); border-radius: 14px;
  font-size: min(3.4vh, 18px); font-weight: bold; line-height: 1.05; box-sizing: border-box; }
#touch .t.on { background: rgba(78,42,132,.9); transform: translateY(3px); box-shadow: 0 1px 0 #2a1550; }
#touch .round { border-radius: 50%; }
/* menu: the game shrinks a little so a d-pad (left) and OK / BACK (right) sit beside it */
html.touch { --side: min(15vw, 112px); }
html.touch[data-touch=menu] #game { width: calc(100vw - 2 * var(--side)); margin: 0 auto; }
html.touch[data-touch=keyboard] #game { height: calc(100dvh - min(46vh, 230px)); }
#touch .dpad { position: absolute; left: max(4px, env(safe-area-inset-left)); top: 50%; transform: translateY(-50%); width: calc(var(--side) - 8px); height: calc(var(--side) - 8px); }
#touch .dpad .t { width: 36%; height: 36%; font-size: min(4.5vh, 22px); border-radius: 10px; }
#touch .okback { position: absolute; right: max(4px, env(safe-area-inset-right)); top: 50%; transform: translateY(-50%); width: calc(var(--side) - 8px);
  display: flex; flex-direction: column; gap: 12px; align-items: center; }
#touch .okback .t { position: relative; width: min(72%, 70px); aspect-ratio: 1; height: auto; font-size: min(3.4vh, 15px); }
#touch .okback .ok { border-color: #39ff88; width: 92%; }
#touch .okback .bk { border-color: #ff4f64; }
/* fight: joystick bottom-left, buttons bottom-right, pause top-center */
#touch .stick { pointer-events: auto; position: absolute; left: max(14px, env(safe-area-inset-left)); bottom: max(12px, env(safe-area-inset-bottom));
  width: min(44vh, 210px); height: min(44vh, 210px); border-radius: 50%; background: radial-gradient(circle, rgba(36,20,80,.35), rgba(20,10,44,.25) 70%); border: 3px solid rgba(78,42,132,.9); }
#touch .knob { position: absolute; left: 30%; top: 30%; width: 40%; height: 40%; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #9b6bff, #4e2a84 70%); border: 3px solid #cbb8ff; opacity: .7; pointer-events: none; }
#touch .tick { position: absolute; left: 50%; transform: translateX(-50%); font-size: min(2.6vh, 12px); color: #cbb8ff; opacity: .8; pointer-events: none; }
#touch .fbtns { position: absolute; right: max(12px, env(safe-area-inset-right)); bottom: max(12px, env(safe-area-inset-bottom)); display: grid;
  grid-template-columns: repeat(3, min(17vh, 82px)); grid-template-rows: repeat(2, min(17vh, 82px)); gap: min(2.4vh, 10px); }
#touch .fbtns .t { position: relative; font-size: min(2.7vh, 13px); background: rgba(26,15,54,.6); }
#touch .punch { border-color: #ff4f64; } #touch .kick { border-color: #ffd23f; } #touch .s1 { border-color: #39ff88; }
#touch .s2 { border-color: #9fe0ff; } #touch .jump { border-color: #cbb8ff; } #touch .block { border-color: #9a8cc0; }
#touch .pause { left: 50%; top: max(70px, 15vh); transform: translateX(-50%); width: 76px; height: 34px; font-size: 12px; border-radius: 10px; }
#touch .pause.on { transform: translateX(-50%) translateY(2px); }
/* name entry keyboard */
#touch .keys { position: absolute; left: 50%; bottom: max(6px, env(safe-area-inset-bottom)); transform: translateX(-50%); display: grid;
  grid-template-columns: repeat(10, min(8.2vw, 9vh, 52px)); gap: 5px; }
#touch .keys .t { position: relative; height: min(9vh, 44px); font-size: min(3.4vh, 17px); border-radius: 8px; }
#touch .keys .wide { grid-column: span 2; }
#touch .keys .ok { border-color: #39ff88; } #touch .keys .bk { border-color: #ff4f64; }
#rotate { display: none; position: fixed; inset: 0; z-index: 30; background: #07040f; color: #fff3d6; align-items: center; justify-content: center;
  flex-direction: column; gap: 16px; text-align: center; font: 20px 'VCR OSD Mono', monospace; padding: 24px; }
#rotate .ph { width: 46px; height: 78px; border: 4px solid #9b6bff; border-radius: 10px; animation: turn 1.6s ease-in-out infinite; }
@keyframes turn { 0%, 30% { transform: rotate(0); } 60%, 100% { transform: rotate(-90deg); } }
@media (orientation: portrait) { html.touch #rotate { display: flex; } }
`;

class TouchControls {
  private root?: HTMLDivElement;
  private mode: TouchMode = 'menu';
  private bits = 0;
  private stick?: HTMLDivElement;
  private knob?: HTMLDivElement;
  private stickPtr: number | null = null;
  private ptrs = new Map<number, { x: number; y: number }>();
  /** Menu keys currently held down by a touch (so each sends keydown once, keyup on release). */
  private held = new Set<string>();
  private s1?: HTMLDivElement;
  private s2?: HTMLDivElement;
  enabled = false;

  start(): void {
    if (this.root || !isTouchDevice()) return;
    this.enabled = true;
    document.documentElement.classList.add('touch');
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);

    const rotate = document.createElement('div');
    rotate.id = 'rotate';
    rotate.innerHTML =
      '<div class="ph"></div><div>Turn your phone sideways<br>to play THREE LIVES</div>';
    document.body.append(rotate);

    const r = (this.root = document.createElement('div'));
    r.id = 'touch';
    const b = (cls: string, k: string, label: string, style = '') =>
      `<div class="t ${cls}" data-k="${k}" style="${style}">${label}</div>`;
    r.innerHTML =
      `<div class="layer menu"><div class="dpad">` +
      b('', 'm:up', '▲', 'left:32%;top:0') +
      b('', 'm:left', '◀', 'left:0;top:32%') +
      b('', 'm:right', '▶', 'right:0;top:32%') +
      b('', 'm:down', '▼', 'left:32%;bottom:0') +
      `</div><div class="okback">` +
      b('round ok', 'm:enter', 'OK') +
      b('round bk', 'm:esc', 'BACK') +
      `</div></div>` +
      `<div class="layer fight"><div class="stick"><div class="tick" style="top:4px">JUMP</div>` +
      `<div class="tick" style="bottom:4px">BLOCK</div><div class="knob"></div></div>` +
      `<div class="fbtns">` +
      b('round jump', 'up', 'JUMP') +
      b('round punch', 'punch', 'PUNCH') +
      b('round kick', 'kick', 'KICK') +
      b('round block', 'down', 'BLOCK') +
      b('round s1', 'special1', 'SPECIAL') +
      b('round s2', 'special2', 'SPECIAL 2') +
      `</div>` +
      b('pause', 'm:esc', 'PAUSE') +
      `</div>` +
      `<div class="layer kbd"><div class="keys">` +
      [...'1234567890QWERTYUIOPASDFGHJKL'].map((c) => b('', `m:${c}`, c)).join('') +
      b('bk', 'm:back', '⌫') +
      [...'ZXCVBNM'].map((c) => b('', `m:${c}`, c)).join('') +
      b('bk', 'm:esc', 'BACK') +
      b('wide ok', 'm:enter', 'OK') +
      `</div></div>`;
    document.body.append(r);
    this.stick = r.querySelector('.stick') as HTMLDivElement;
    this.knob = r.querySelector('.knob') as HTMLDivElement;
    this.s1 = r.querySelector('.s1') as HTMLDivElement;
    this.s2 = r.querySelector('.s2') as HTMLDivElement;
    this.setMode('menu');

    const opts = { passive: false } as const;
    const down = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (!r.contains(t)) return; // taps on the canvas go to Phaser as usual
      e.preventDefault();
      if (this.stickPtr === null && this.stick?.contains(t)) this.stickPtr = e.pointerId;
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.recompute();
    };
    const move = (e: PointerEvent) => {
      if (!this.ptrs.has(e.pointerId)) return;
      e.preventDefault();
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.recompute();
    };
    const up = (e: PointerEvent) => {
      if (!this.ptrs.delete(e.pointerId)) return;
      if (e.pointerId === this.stickPtr) this.stickPtr = null;
      this.recompute();
    };
    document.addEventListener('pointerdown', down, opts);
    document.addEventListener('pointermove', move, opts);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
    // No pinch-zoom, double-tap zoom, long-press menus, or page scroll.
    for (const ev of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu'])
      document.addEventListener(ev, (e) => e.preventDefault(), opts);
    document.addEventListener('touchmove', (e) => e.preventDefault(), opts);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.release();
    });
  }

  /** Which controls to show. Fight calls this every frame; other scenes rely on 'menu'. */
  setMode(m: TouchMode): void {
    if (!this.root || (m === this.mode && this.root.dataset.mode)) return;
    this.release();
    this.mode = m;
    this.root.dataset.mode = m;
    // Menus and name entry resize the canvas to make room; Phaser re-fits on resize.
    document.documentElement.dataset.touch = m;
    window.dispatchEvent(new Event('resize'));
  }

  /** Label the specials with this life's move names (like the phone controller). */
  setCharacter(id: string): void {
    if (!this.s1 || !this.s2) return;
    const name = (m: string) => (getMove(id, m)?.name ?? '').toUpperCase();
    const fit = (el: HTMLDivElement, t: string) => {
      el.textContent = t;
      el.style.fontSize = t.length > 9 ? 'min(2vh, 9px)' : t.length > 6 ? 'min(2.4vh, 11px)' : '';
      el.style.wordBreak = 'break-word';
    };
    fit(this.s1, name('special1') || 'SPECIAL');
    fit(this.s2, name('special2') || name('special1') || 'SPECIAL 2');
  }

  /** Merge held fight buttons into an InputFrame (in place). */
  apply(frame: InputFrame): void {
    if (this.mode !== 'fight' || !this.bits) return;
    INPUT_KEYS.forEach((k) => {
      if (this.bits & BIT[k]) frame[k] = true;
    });
  }

  private release(): void {
    this.ptrs.clear();
    this.stickPtr = null;
    this.recompute();
  }

  private stickBits(p: { x: number; y: number }): number {
    const s = this.stick as HTMLDivElement;
    const r = s.getBoundingClientRect();
    const R = r.width / 2;
    let dx = (p.x - (r.left + R)) / R;
    let dy = (p.y - (r.top + R)) / R;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    (this.knob as HTMLDivElement).style.transform =
      `translate(${dx * R * 0.6}px, ${dy * R * 0.6}px)`;
    if (len < 0.3) return 0;
    const a = (Math.atan2(-dy, dx) * 180) / Math.PI;
    let b = 0;
    if (a > -67 && a < 67) b |= BIT.right;
    if (a > 113 || a < -113) b |= BIT.left;
    if (a > 30 && a < 150) b |= BIT.up;
    if (a < -30 && a > -150) b |= BIT.down;
    return b;
  }

  private recompute(): void {
    if (!this.root) return;
    let bits = 0;
    const keys = new Set<string>();
    const pressedEls = new Set<Element>();
    for (const [id, p] of this.ptrs) {
      if (id === this.stickPtr && this.mode === 'fight') {
        bits |= this.stickBits(p);
        continue;
      }
      const el = document
        .elementFromPoint(p.x, p.y)
        ?.closest?.('#touch [data-k]') as HTMLElement | null;
      if (!el || el.offsetParent === null) continue;
      pressedEls.add(el);
      const k = el.dataset.k ?? '';
      if (k.startsWith('m:')) keys.add(k.slice(2));
      else bits |= BIT[k] ?? 0;
    }
    if (this.stickPtr === null && this.knob) this.knob.style.transform = '';
    this.root
      .querySelectorAll('[data-k]')
      .forEach((el) => el.classList.toggle('on', pressedEls.has(el)));
    if (bits & ~this.bits && navigator.vibrate) navigator.vibrate(12);
    this.bits = bits;
    for (const k of this.held) if (!keys.has(k)) keyEvent('keyup', k);
    for (const k of keys)
      if (!this.held.has(k)) {
        keyEvent('keydown', k);
        if (navigator.vibrate) navigator.vibrate(10);
      }
    this.held = keys;
  }
}

export const touch = new TouchControls();
