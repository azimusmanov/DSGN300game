import Phaser from 'phaser';
import { addText } from '../render/text';
import { fadeIn, fadeTo } from '../render/transition';
import { devOverlays, renderPanel } from '../render/devOverlays';
import { fetchAdmin } from '../net/admin';

/**
 * LIVE MATCHES (dev / admin): every online match in progress, full screen, refreshed every
 * 1.5 s from the server's read-only /admin/matches. ESC goes back to the dev menu.
 */
export class LiveMatchesScene extends Phaser.Scene {
  constructor() {
    super('LiveMatches');
  }

  create(): void {
    fadeIn(this);
    devOverlays.suppress(true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => devOverlays.suppress(false));
    this.cameras.main.setBackgroundColor('#101418');
    addText(this, 40, 32, 'LIVE MATCHES', {
      fontSize: '26px',
      fontStyle: 'bold',
      color: '#7fdc9a',
    });
    const status = addText(
      this,
      40,
      66,
      'Online matches in progress · refreshes every 1.5 s · ESC back',
      {
        fontSize: '13px',
        color: '#8a96a0',
      },
    );

    const el = document.createElement('div');
    Object.assign(el.style, {
      position: 'fixed',
      zIndex: '14',
      transformOrigin: '0 0',
      pointerEvents: 'none',
      font: '17px "VCR OSD Mono", monospace',
      color: '#fff3d6',
      width: '880px',
    });
    document.body.append(el);
    const place = () => {
      const r = document.querySelector('#game canvas')?.getBoundingClientRect();
      if (!r) return;
      const s = r.width / 960;
      Object.assign(el.style, {
        left: `${r.left + 40 * s}px`,
        top: `${r.top + 100 * s}px`,
        transform: `scale(${s})`,
      });
    };
    let alive = true;
    const poll = async () => {
      const st = await fetchAdmin();
      if (!alive) return;
      el.innerHTML = renderPanel(st, 16);
      status.setText(
        `Online matches in progress · updated ${new Date().toLocaleTimeString()} · ESC back`,
      );
      place();
    };
    void poll();
    const t = window.setInterval(poll, 1500);
    addEventListener('resize', place);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      alive = false;
      clearInterval(t);
      removeEventListener('resize', place);
      el.remove();
    });
    this.input.keyboard?.once('keydown-ESC', () => fadeTo(this, 'DevMenu'));
    this.input.keyboard?.once('keydown-ENTER', () => fadeTo(this, 'DevMenu'));
  }
}
