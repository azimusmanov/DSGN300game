import Phaser from 'phaser';
import { CHARACTER_IDS, STAGE_IDS } from '@three-lives/engine';
import { GAME_HEIGHT } from '../config';
import { lookFor } from '../render/characterLook';
import { STAGE_LOOKS } from '../render/stages';
import { addText } from '../render/text';
import type { FightConfig, FightMode } from './Fight';
import { fadeIn, fadeTo } from '../render/transition';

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
];
const MODE_NAMES: Record<string, string> = {
  showcase: 'SHOWCASE: scripted moves, loops forever',
  cpuVsCpu: 'CPU VS CPU: two bots, full match',
  viewer: 'ANIMATION VIEWER: every sprite, side by side',
  'ending:standard': 'ENDING: THE STANDARD PLAN (win screen + slideshow)',
  'ending:sidequest': 'ENDING: THE SIDE QUEST (win screen + slideshow)',
  'ending:pioneer': 'ENDING: THE CAREER PIONEER (win screen + slideshow)',
};

/** Calm, plain developer menu. Reached with the hidden code on the title screen. */
export class DevMenuScene extends Phaser.Scene {
  private rows: Row[] = [];
  private values: number[] = [0, 1, 2, 0, 1];
  private cursor = 0;
  private texts: Phaser.GameObjects.Text[] = [];

  constructor() {
    super('DevMenu');
  }

  create(): void {
    fadeIn(this);
    this.rows = [
      { label: 'MODE', options: MODES, show: (v) => MODE_NAMES[v] ?? v },
      { label: 'P1', options: CHARACTER_IDS, show: (v) => lookFor(v).name },
      { label: 'P2', options: CHARACTER_IDS, show: (v) => lookFor(v).name },
      { label: 'STAGE', options: STAGE_IDS, show: (v) => STAGE_LOOKS[v]?.name ?? v },
      { label: 'CPU LEVEL', options: ['easy', 'normal'], show: (v) => v.toUpperCase() },
    ];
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
      this.texts.push(addText(this, 60, 120 + i * 40, '', { fontSize: '18px', color: '#d7dde2' }));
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
    const pick = this.value(0);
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
