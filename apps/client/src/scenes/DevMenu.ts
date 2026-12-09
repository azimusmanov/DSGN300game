import Phaser from 'phaser';
import { CHARACTER_IDS, STAGE_IDS } from '@three-lives/engine';
import { GAME_HEIGHT } from '../config';
import { lookFor } from '../render/characterLook';
import { STAGE_LOOKS } from '../render/stages';
import { addText } from '../render/text';
import type { FightConfig, FightMode } from './Fight';
import { fadeIn, fadeTo } from '../render/transition';
import { devOverlays, overlayPrefs, setOverlayPref } from '../render/devOverlays';

/** Rows from this index on are the OVERLAYS toggles (saved at once, not used by ENTER). */
const OVERLAY_ROW = 5;

interface Row {
  label: string;
  options: readonly string[];
  show: (v: string) => string;
}

const MODES: string[] = [
  'showcase',
  'cpuVsCpu',
  'viewer',
  'ending:standard',
  'ending:sidequest',
  'ending:pioneer',
  'admin:live',
];
const MODE_NAMES: Record<string, string> = {
  showcase: 'SHOWCASE: scripted moves, loops forever',
  cpuVsCpu: 'CPU VS CPU: two bots, full match',
  viewer: 'ANIMATION VIEWER: every sprite, side by side',
  'ending:standard': 'ENDING: THE STANDARD PLAN (win screen + slideshow)',
  'ending:sidequest': 'ENDING: THE SIDE QUEST (win screen + slideshow)',
  'ending:pioneer': 'ENDING: THE CAREER PIONEER (win screen + slideshow)',
  'admin:live': 'LIVE MATCHES (ADMIN): online matches in progress, full screen',
};

/** Calm, plain developer menu. Reached with the hidden code on the title screen. */
export class DevMenuScene extends Phaser.Scene {
  private rows: Row[] = [];
  private values: number[] = [0, 1, 2, 0, 1, 0, 0];
  private cursor = 0;
  private texts: Phaser.GameObjects.Text[] = [];

  constructor() {
    super('DevMenu');
  }

  create(): void {
    fadeIn(this);
    devOverlays.suppress(true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => devOverlays.suppress(false));
    this.rows = [
      { label: 'MODE', options: MODES, show: (v) => MODE_NAMES[v] ?? v },
      { label: 'P1', options: CHARACTER_IDS, show: (v) => lookFor(v).name },
      { label: 'P2', options: CHARACTER_IDS, show: (v) => lookFor(v).name },
      { label: 'STAGE', options: STAGE_IDS, show: (v) => STAGE_LOOKS[v]?.name ?? v },
      { label: 'CPU LEVEL', options: ['easy', 'normal'], show: (v) => v.toUpperCase() },
      {
        label: 'QR CODE',
        options: ['off', 'on'],
        show: (v) => (v === 'on' ? 'ON  (corner QR + tinyurl.com/dsgn300, every screen)' : 'OFF'),
      },
      {
        label: 'LIVE MATCH',
        options: ['off', 'on'],
        show: (v) => (v === 'on' ? 'ON  (online matches panel, every screen)' : 'OFF'),
      },
    ];
    const prefs = overlayPrefs();
    this.values[OVERLAY_ROW] = prefs.qr ? 1 : 0;
    this.values[OVERLAY_ROW + 1] = prefs.live ? 1 : 0;
    this.texts = [];
    this.cameras.main.setBackgroundColor('#101418');

    addText(this, 40, 32, 'DEV MODE', { fontSize: '26px', fontStyle: 'bold', color: '#7fdc9a' });
    addText(
      this,
      40,
      66,
      'Preview fights, sprites, and animations. Nothing here affects the real game.',
      {
        fontSize: '13px',
        color: '#8a96a0',
      },
    );

    this.rows.forEach((_, i) => {
      const y = 112 + i * 34 + (i >= OVERLAY_ROW ? 26 : 0);
      this.texts.push(addText(this, 60, y, '', { fontSize: '18px', color: '#d7dde2' }));
    });
    addText(this, 40, 112 + OVERLAY_ROW * 34 + 4, 'OVERLAYS  (saved, off by default)', {
      fontSize: '13px',
      color: '#7fdc9a',
    });

    addText(
      this,
      40,
      GAME_HEIGHT - 120,
      [
        '↑/↓ choose row   ←/→ change   ENTER start   ESC back to title',
        '',
        'In a dev fight:  P pause   . step one frame (while paused)   1/2/3/4 speed ¼ ½ 1 2',
        '                 H hitboxes + state readout   R restart   ESC back here',
      ].join('\n'),
      { fontSize: '13px', color: '#8a96a0' },
    );

    const kb = this.input.keyboard;
    kb?.on('keydown-UP', () => this.move(-1));
    kb?.on('keydown-DOWN', () => this.move(1));
    kb?.on('keydown-LEFT', () => this.change(-1));
    kb?.on('keydown-RIGHT', () => this.change(1));
    kb?.on('keydown-ENTER', () => this.start());
    kb?.on('keydown-ESC', () => fadeTo(this, 'Title'));
    this.refresh();
  }

  private move(d: number): void {
    this.cursor = (this.cursor + d + this.rows.length) % this.rows.length;
    this.refresh();
  }

  private change(d: number): void {
    const n = this.rows[this.cursor].options.length;
    this.values[this.cursor] = (this.values[this.cursor] + d + n) % n;
    if (this.cursor === OVERLAY_ROW) setOverlayPref({ qr: this.value(OVERLAY_ROW) === 'on' });
    if (this.cursor === OVERLAY_ROW + 1)
      setOverlayPref({ live: this.value(OVERLAY_ROW + 1) === 'on' });
    this.refresh();
  }

  private value(i: number): string {
    return this.rows[i].options[this.values[i]];
  }

  private refresh(): void {
    this.rows.forEach((row, i) => {
      const on = i === this.cursor;
      this.texts[i]
        .setText(`${on ? '▸' : ' '} ${row.label.padEnd(10)} ◀ ${row.show(this.value(i))} ▶`)
        .setColor(on ? '#7fdc9a' : '#d7dde2');
    });
  }

  private start(): void {
    if (this.cursor >= OVERLAY_ROW) return this.change(1); // ENTER flips a toggle
    const pick = this.value(0);
    if (pick === 'admin:live') {
      fadeTo(this, 'LiveMatches');
      return;
    }
    if (pick.startsWith('ending:')) {
      // Skip the fight: that life wins at once, then graduation screen -> its ending.
      const life = pick.slice('ending:'.length);
      const home: Record<string, string> = {
        standard: 'suburb',
        sidequest: 'show',
        pioneer: 'office',
      };
      const cfg: FightConfig = {
        player: life,
        bot: CHARACTER_IDS.find((c) => c !== life) ?? 'pioneer',
        stage: home[life] ?? 'show',
        difficulty: 'normal',
        mode: 'vsCpu',
        autoWin: true,
      };
      fadeTo(this, 'Fight', cfg);
      return;
    }
    const mode = pick as FightMode;
    if (mode === 'viewer') {
      fadeTo(this, 'AnimViewer', { character: this.value(1) });
      return;
    }
    const cfg: FightConfig = {
      player: this.value(1),
      bot: this.value(2),
      stage: this.value(3),
      difficulty: this.value(4) as FightConfig['difficulty'],
      mode,
      dev: true,
    };
    fadeTo(this, 'Fight', cfg);
  }
}
