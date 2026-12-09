import { CHARACTER_LOOKS } from './characterLook';
import { STAGE_LOOKS } from './stages';
import { qrCanvas } from '../net/qr';
import { fetchAdmin, fmtTime, type AdminStats } from '../net/admin';
import { GAME_URL } from './fightQr';

/**
 * Dev-menu OVERLAYS (off by default, remembered in localStorage), drawn as DOM over the
 * canvas so they show on every screen:
 *   - QR: a corner QR to the game with tinyurl.com/dsgn300 under it.
 *   - LIVE: a compact admin panel of online matches in progress + lobby counts.
 * QR sits mid-left, LIVE top-right; both follow the canvas (letterboxing, resizes).
 */
const KEY = 'threeLives.devOverlays';
export interface OverlayPrefs {
  qr: boolean;
  live: boolean;
}
export function overlayPrefs(): OverlayPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<OverlayPrefs>;
    return { qr: raw.qr === true, live: raw.live === true };
  } catch {
    return { qr: false, live: false };
  }
}
export function setOverlayPref(patch: Partial<OverlayPrefs>): void {
  localStorage.setItem(KEY, JSON.stringify({ ...overlayPrefs(), ...patch }));
  devOverlays.refresh();
}

const shortLife = (id: string) => CHARACTER_LOOKS[id]?.short ?? id;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** One match as a line of HTML (shared with the full-screen admin scene's style). */
export function matchLine(m: AdminStats['matches'][number]): string {
  const [a, b] = m.players;
  const who = (p: typeof a, i: number) => {
    if (!p) return '<span style="color:#9a8cc0">(left)</span>';
    const css = CHARACTER_LOOKS[p.char]?.css ?? '#fff';
    const hp = m.live ? ` <span style="color:#7fffd4">${m.live.hp[i]}HP</span>` : '';
    return `${esc(p.name)} <span style="color:${css}">${esc(shortLife(p.char))}</span>${hp}`;
  };
  const live = m.live
    ? m.live.phase === 'matchEnd'
      ? ' · FINISHED'
      : ` · ROUND ${m.live.round} (${m.live.wins.join('-')}) · ${m.live.timer}s left`
    : '';
  return (
    `<div style="margin:3px 0">${who(a, 0)} <b style="color:#ff8a8a">vs</b> ${who(b, 1)}` +
    `<div style="color:#9a8cc0;font-size:.85em">${esc(STAGE_LOOKS[m.stage]?.name ?? m.stage)}${live} · ${fmtTime(m.seconds)}${m.kind === 'private' ? ' · PRIVATE' : ''}</div></div>`
  );
}

class DevOverlays {
  private qr?: HTMLDivElement;
  private live?: HTMLDivElement;
  private timer = 0;
  private started = false;
  private hidden = false;

  /** Dev menu and the full-screen admin view hide the overlays (they'd cover the list). */
  suppress(on: boolean): void {
    this.hidden = on;
    for (const el of [this.qr, this.live]) if (el) el.style.display = on ? 'none' : '';
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    addEventListener('resize', () => this.place());
    // Phaser re-fits the canvas after resize events; place again once it has.
    setInterval(() => this.place(), 1000);
    this.refresh();
  }

  private canvasRect(): DOMRect | null {
    return document.querySelector('#game canvas')?.getBoundingClientRect() ?? null;
  }

  /** Position both overlays in game pixels (960x540) over the canvas. */
  private place(): void {
    const r = this.canvasRect();
    if (!r) return;
    const s = r.width / 960;
    if (this.qr)
      Object.assign(this.qr.style, {
        left: `${r.left + 10 * s}px`,
        top: `${r.top + 200 * s}px`,
        transform: `scale(${s})`,
      });
    if (this.live)
      Object.assign(this.live.style, {
        left: `${r.left + (960 - 10 - 220) * s}px`,
        top: `${r.top + 104 * s}px`,
        transform: `scale(${s})`,
      });
  }

  refresh(): void {
    const p = overlayPrefs();
    if (p.qr && !this.qr) {
      const el = document.createElement('div');
      Object.assign(el.style, {
        position: 'fixed',
        zIndex: '15',
        transformOrigin: '0 0',
        pointerEvents: 'none',
        background: 'rgba(10,6,20,.8)',
        border: '2px solid #b36bff',
        borderRadius: '6px',
        padding: '4px 4px 3px',
        textAlign: 'center',
        font: '10px "VCR OSD Mono", monospace',
        color: '#fff3d6',
        width: '80px',
        boxSizing: 'border-box',
      });
      const c = qrCanvas(GAME_URL, 2);
      Object.assign(c.style, {
        width: '70px',
        height: '70px',
        imageRendering: 'pixelated',
        display: 'block',
        margin: '0 auto',
      });
      const t = document.createElement('div');
      t.innerHTML = 'SCAN TO PLAY<br>tinyurl.com/dsgn300';
      Object.assign(t.style, { marginTop: '3px', lineHeight: '1.15', fontSize: '8px' });
      el.append(c, t);
      document.body.append(el);
      this.qr = el;
      if (this.hidden) el.style.display = 'none';
    } else if (!p.qr && this.qr) {
      this.qr.remove();
      this.qr = undefined;
    }
    if (p.live && !this.live) {
      const el = document.createElement('div');
      Object.assign(el.style, {
        position: 'fixed',
        zIndex: '15',
        transformOrigin: '0 0',
        pointerEvents: 'none',
        background: 'rgba(10,6,20,.82)',
        border: '2px solid #4e2a84',
        borderRadius: '6px',
        padding: '6px 8px',
        font: '11px "VCR OSD Mono", monospace',
        color: '#fff3d6',
        width: '220px',
        boxSizing: 'border-box',
      });
      el.textContent = 'LIVE MATCHES…';
      document.body.append(el);
      this.live = el;
      if (this.hidden) el.style.display = 'none';
      const poll = async () => {
        const st = await fetchAdmin();
        if (!this.live) return;
        this.live.innerHTML = renderPanel(st, 4);
      };
      void poll();
      this.timer = window.setInterval(poll, 2000);
    } else if (!p.live && this.live) {
      clearInterval(this.timer);
      this.live.remove();
      this.live = undefined;
    }
    this.place();
  }

  /** True when the dev QR overlay is showing (fights skip their own demo QR then). */
  qrOn(): boolean {
    return !!this.qr;
  }
}

export function renderPanel(st: AdminStats | null, max: number): string {
  if (!st) return '<div style="color:#ff8a8a">LIVE MATCHES · SERVER UNREACHABLE</div>';
  const head =
    `<div style="color:#ffd23f;margin-bottom:3px">LIVE MATCHES (${st.matches.length})</div>` +
    `<div style="color:#7fffd4;font-size:.9em;margin-bottom:4px">LOBBY: ${st.lobby.waiting} waiting${st.lobby.cpu ? ` · ${st.lobby.cpu} vs CPU` : ''}</div>`;
  const rows = st.matches.slice(0, max).map(matchLine).join('');
  const more =
    st.matches.length > max
      ? `<div style="color:#9a8cc0">+${st.matches.length - max} more</div>`
      : '';
  return head + (rows || '<div style="color:#9a8cc0">no matches right now</div>') + more;
}

export const devOverlays = new DevOverlays();
