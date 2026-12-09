import type { InputFrame } from '@three-lives/engine';
import { getMove, INPUT_KEYS } from '@three-lives/engine';
import { serverUrl } from './online';
import { qrCanvas } from './qr';

/**
 * Phone controller (host side). This browser registers a session code with the room
 * server; a phone that scans the QR opens /pad?s=<code> and streams its buttons as a
 * bitmask (INPUT_KEYS order, then bit 8 = pause). The bits are merged into the keyboard's
 * InputFrame (input/keyboard.ts), so the phone plays player 1 in CPU mode and this
 * browser's player online. Nothing connects until CONNECT PHONE is opened once.
 */

const PAUSE_BIT = 1 << INPUT_KEYS.length;

function sessionCode(): string {
  const k = 'threeLives.padSession';
  let s = sessionStorage.getItem(k);
  if (!s) {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    s = Array.from({ length: 6 }, () => A[Math.floor(Math.random() * A.length)]).join('');
    sessionStorage.setItem(k, s);
  }
  return s;
}

function padUrl(code: string): string {
  // Deployed: the game server serves /pad. Local dev: Vite serves public/pad.html.
  if (location.protocol === 'https:') return `${location.origin}/pad?s=${code}`;
  const base = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  return `${base}pad.html?s=${code}`;
}

function toast(text: string): void {
  const el = document.createElement('div');
  el.textContent = text;
  Object.assign(el.style, {
    position: 'fixed',
    left: '50%',
    top: '18px',
    transform: 'translateX(-50%)',
    background: 'rgba(13,6,32,0.92)',
    color: '#9fe0ff',
    border: '2px solid #4e2a84',
    borderRadius: '8px',
    padding: '8px 16px',
    font: '16px "VCR OSD Mono", monospace',
    zIndex: '1000',
    pointerEvents: 'none',
    transition: 'opacity 0.4s',
  });
  document.body.appendChild(el);
  setTimeout(() => (el.style.opacity = '0'), 1800);
  setTimeout(() => el.remove(), 2300);
}

class PadHost {
  readonly code = sessionCode();
  connected = false;
  private bits = 0;
  private lastInput = 0;
  private ws: WebSocket | null = null;
  private started = false;
  private overlay: HTMLDivElement | null = null;
  private statusEl: HTMLDivElement | null = null;

  /** Open (or keep) the connection to the server and register this browser's code. */
  private character: string | null = null;

  /** Tell the phone which life this player uses, so its special buttons show the move names. */
  setCharacter(id: string): void {
    if (this.character === id) return;
    this.character = id;
    this.sendInfo();
  }

  private sendInfo(): void {
    const id = this.character;
    if (!id || this.ws?.readyState !== 1) return;
    const n = (m: string) => (getMove(id, m)?.name ?? '').toUpperCase();
    this.ws.send(JSON.stringify({ t: 'pad-info', s1: n('special1'), s2: n('special2'), name: '' }));
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    sessionStorage.setItem('threeLives.padActive', '1');
    this.open();
  }

  private open(): void {
    let ws: WebSocket;
    try {
      ws = new WebSocket(serverUrl());
    } catch {
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'pad-host', s: this.code }));
      this.sendInfo();
    };
    ws.onmessage = (ev) => {
      let m: { t: string; connected?: boolean; b?: number };
      try {
        m = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (m.t === 'pad-status') this.setConnected(!!m.connected);
      else if (m.t === 'pad-input') this.setBits(Number(m.b) | 0);
    };
    ws.onclose = () => {
      this.ws = null;
      if (this.connected) this.setConnected(false);
      // Keep the code alive: reconnect quietly (the phone page reconnects too).
      setTimeout(() => this.open(), 2000);
    };
  }

  private setConnected(on: boolean): void {
    if (on === this.connected) return;
    this.connected = on;
    if (!on) this.setBits(0);
    toast(on ? 'PHONE CONNECTED' : 'PHONE DISCONNECTED');
    if (on) this.hideOverlay();
    this.renderStatus();
  }

  private setBits(b: number): void {
    this.lastInput = performance.now();
    const was = this.bits;
    this.bits = b;
    // Pause button: same as pressing ESC (opens the pause menu, or closes it).
    if (b & PAUSE_BIT && !(was & PAUSE_BIT)) {
      for (const type of ['keydown', 'keyup'])
        document.body.dispatchEvent(
          new KeyboardEvent(type, {
            key: 'Escape',
            code: 'Escape',
            keyCode: 27,
            which: 27,
            bubbles: true,
          }),
        );
    }
  }

  /** Merge the phone's held buttons into an InputFrame (in place). */
  apply(frame: InputFrame): void {
    if (!this.bits) return;
    // The phone resends its state every 250 ms; silence means it's gone: release everything.
    if (performance.now() - this.lastInput > 1500) {
      this.bits = 0;
      return;
    }
    INPUT_KEYS.forEach((k, i) => {
      if (this.bits & (1 << i)) frame[k] = true;
    });
  }

  isOverlayOpen(): boolean {
    return !!this.overlay;
  }

  /** The CONNECT PHONE overlay: QR code, URL, and code. Click / ESC / Enter closes it. */
  showOverlay(): void {
    this.start();
    if (this.overlay) return;
    const url = padUrl(this.code);
    const o = document.createElement('div');
    Object.assign(o.style, {
      position: 'fixed',
      inset: '0',
      background: 'rgba(5,2,12,0.8)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: '999',
      font: '16px "VCR OSD Mono", monospace',
      color: '#fff3d6',
    });
    const card = document.createElement('div');
    Object.assign(card.style, {
      background: '#0d0620',
      border: '3px solid #4e2a84',
      borderRadius: '12px',
      padding: '22px 28px',
      textAlign: 'center',
      maxWidth: '92vw',
    });
    const h = document.createElement('div');
    h.textContent = 'CONNECT PHONE';
    Object.assign(h.style, {
      font: '22px "Press Start 2P", monospace',
      color: '#9fe0ff',
      marginBottom: '14px',
    });
    const qr = qrCanvas(url, 6);
    Object.assign(qr.style, {
      width: 'min(300px, 50vh)',
      height: 'min(300px, 50vh)',
      imageRendering: 'pixelated',
      borderRadius: '6px',
    });
    const info = document.createElement('div');
    info.innerHTML =
      `Scan with your phone camera to use it as a controller<br>` +
      `<span style="color:#cbb8ff;font-size:13px">${url}</span><br>` +
      `CODE <b style="color:#7fffd4;font-size:22px;letter-spacing:4px">${this.code}</b>`;
    Object.assign(info.style, { marginTop: '12px', lineHeight: '1.6' });
    const status = document.createElement('div');
    Object.assign(status.style, { marginTop: '10px', fontSize: '14px' });
    const close = document.createElement('div');
    close.textContent = 'CLICK / ESC / ENTER: CLOSE';
    Object.assign(close.style, { marginTop: '10px', fontSize: '12px', color: '#9a8cc0' });
    card.append(h, qr, info, status, close);
    o.appendChild(card);
    o.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.hideOverlay();
    });
    document.body.appendChild(o);
    this.overlay = o;
    this.statusEl = status;
    this.renderStatus();
    window.addEventListener('keydown', this.onKey, true);
  }

  private onKey = (e: KeyboardEvent) => {
    // While the overlay is up it eats the keyboard (so ESC doesn't also leave the screen).
    e.stopImmediatePropagation();
    e.preventDefault();
    if (e.key === 'Escape' || e.key === 'Enter') this.hideOverlay();
  };

  hideOverlay(): void {
    if (!this.overlay) return;
    this.overlay.remove();
    this.overlay = null;
    this.statusEl = null;
    window.removeEventListener('keydown', this.onKey, true);
  }

  private renderStatus(): void {
    if (!this.statusEl) return;
    this.statusEl.textContent = this.connected ? 'PHONE CONNECTED' : 'WAITING FOR PHONE...';
    this.statusEl.style.color = this.connected ? '#7fffd4' : '#ffd23f';
  }
}

export const padHost = new PadHost();
// A phone was connected before a reload: keep the session registered.
if (sessionStorage.getItem('threeLives.padActive')) padHost.start();
// Dev/test hook: the phone link for this browser (used by the two-browser test).
(window as unknown as Record<string, unknown>).__pad = () => ({
  code: padHost.code,
  url: padUrl(padHost.code),
  connected: padHost.connected,
});
