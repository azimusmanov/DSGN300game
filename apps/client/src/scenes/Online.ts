import Phaser from 'phaser';
import { padHost } from '../net/pad';
import { CHARACTER_IDS } from '@three-lives/engine';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { lookFor } from '../render/characterLook';
import { portraitKey } from '../render/spriteManifest';
import {
  addScreenOverlays,
  createMenuBackdrop,
  STAGE_LOOKS,
  type Backdrop,
} from '../render/stages';
import { addText, addTitle, GRADIENTS } from '../render/text';
import { fadeIn, fadeTo } from '../render/transition';
import { online, type LobbyState, type StartInfo } from '../net/online';
import { displayName } from '../settings';
import type { FightConfig } from './Fight';

const STAGES = ['show', 'odyssey', 'office', 'stoop', 'deathrace'];
const CPU_STAGES = [...STAGES, 'eternalatake', 'letgo', 'believers'];
const CHAR_KEY = 'threeLives.onlineChar';
const MENU = [
  'QUICK MATCH',
  'CREATE PRIVATE ROOM',
  'JOIN PRIVATE ROOM (CODE)',
  'CHANGE NAME',
  'BACK',
];
const savedChar = () => {
  const c = localStorage.getItem(CHAR_KEY) ?? '';
  return (CHARACTER_IDS as readonly string[]).includes(c) ? c : 'standard';
};

/**
 * PLAY ONLINE. QUICK MATCH (the main path): a public lobby listing everyone waiting; the
 * server pairs waiting players at random (each keeps their life, random stage), shows a
 * 3-2-1 MATCHED screen, and after the match both go back to the lobby to be re-paired.
 * While waiting you can fight the CPU; a match found mid-fight takes you straight to it.
 * PRIVATE ROOM: create a room (get a 4-letter code) or join one, then a lobby where each
 * player picks a life (←/→), the host picks the stage (↑/↓), and both press ENTER to ready.
 */
export class OnlineScene extends Phaser.Scene {
  private backdrop?: Backdrop;
  private ui: Phaser.GameObjects.GameObject[] = [];
  private mode: 'menu' | 'join' | 'lobby' | 'quick' | 'matched' = 'menu';
  private matched: StartInfo | null = null;
  private count = 3;
  private dots = 0;
  private menuIndex = 0;
  private code = '';
  private message = '';

  constructor() {
    super('Online');
  }

  create(): void {
    fadeIn(this);
    this.backdrop = createMenuBackdrop(this);
    addScreenOverlays(this);
    this.mode = 'menu';
    this.code = '';
    this.message = '';
    online.onLobby = () => {
      if (this.mode !== 'join' || online.lobby) this.mode = online.lobby ? 'lobby' : this.mode;
      this.message = online.error;
      this.render();
    };
    online.onStart = (s) => this.startMatch(s);
    online.onQuick = () => {
      if (this.mode === 'quick') this.render();
    };
    online.onLeft = undefined;
    if (online.start?.quick) {
      // Paired while fighting the CPU: show the MATCHED screen now.
      this.startMatch(online.start);
      return;
    }
    if (online.quick) {
      this.mode = 'quick'; // back from a match (or from a CPU fight while waiting)
      online.send({ t: 'qpick', cpu: false });
    } else if (online.lobby) this.mode = 'lobby'; // back from a match
    this.time.addEvent({
      delay: 450,
      loop: true,
      callback: () => {
        this.dots = (this.dots + 1) % 4;
        if (this.mode === 'quick') this.render();
      },
    });
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => this.key(e));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      online.onLobby = undefined;
      online.onQuick = undefined;
      online.onStart = undefined;
    });
    this.render();
  }

  /** Both players see MATCHED vs NAME and a 3-2-1, then the fight starts. */
  private startMatch(s: StartInfo): void {
    if (!s.quick) {
      const cfg: FightConfig = {
        player: s.chars[0],
        bot: s.chars[1],
        difficulty: 'normal',
        stage: s.stage,
        mode: 'online',
      };
      fadeTo(this, 'Fight', cfg);
      return;
    }
    this.mode = 'matched';
    this.matched = s;
    this.count = 3;
    this.render();
    this.time.addEvent({
      delay: 1000,
      repeat: 2,
      callback: () => {
        this.count--;
        if (this.count > 0) return this.render();
        const cfg: FightConfig = {
          player: s.chars[0],
          bot: s.chars[1],
          difficulty: 'normal',
          stage: s.stage,
          mode: 'online',
        };
        fadeTo(this, 'Fight', cfg);
      },
    });
  }

  private quickMatch(): void {
    this.mode = 'quick';
    this.connectThen(() => online.send({ t: 'quick', name: displayName(), char: savedChar() }));
  }

  /** Fight the CPU while staying in the queue (a match found mid-fight jumps straight to it). */
  private cpuWhileWaiting(): void {
    const me = savedChar();
    const others = CHARACTER_IDS.filter((c) => c !== me);
    const cfg: FightConfig = {
      player: me,
      bot: others[Math.floor(Math.random() * others.length)],
      difficulty: 'normal',
      stage: CPU_STAGES[Math.floor(Math.random() * CPU_STAGES.length)],
      mode: 'vsCpu',
      quickWait: true,
    };
    online.send({ t: 'qpick', cpu: true });
    fadeTo(this, 'Fight', cfg);
  }

  private async connectThen(fn: () => void): Promise<void> {
    this.message = 'CONNECTING...';
    this.render();
    try {
      await online.connect();
      this.message = '';
      fn();
    } catch {
      this.message = 'CANNOT REACH THE SERVER';
      this.render();
    }
  }

  private myPlayer() {
    const l = online.lobby;
    return l ? l.players[l.you] : null;
  }

  private pick(patch: { char?: string; ready?: boolean; stage?: string }): void {
    online.send({ t: 'pick', ...patch });
  }

  private key(e: KeyboardEvent): void {
    const k = e.key;
    if (this.mode === 'matched') return;
    if (this.mode === 'quick') {
      if (k === 'Escape') {
        online.leave();
        this.mode = 'menu';
        this.message = '';
      } else if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'a' || k === 'd') {
        const i = CHARACTER_IDS.indexOf(savedChar() as (typeof CHARACTER_IDS)[number]);
        const d = k === 'ArrowLeft' || k === 'a' ? -1 : 1;
        const c = CHARACTER_IDS[(i + d + CHARACTER_IDS.length) % CHARACTER_IDS.length];
        localStorage.setItem(CHAR_KEY, c);
        online.send({ t: 'qpick', char: c });
      } else if (k === 'Enter' && online.quick) return this.cpuWhileWaiting();
    } else if (this.mode === 'menu') {
      const n = MENU.length;
      if (k === 'ArrowUp' || k === 'ArrowDown')
        this.menuIndex = (this.menuIndex + (k === 'ArrowUp' ? n - 1 : 1)) % n;
      else if (k === 'Enter') {
        if (this.menuIndex === 0) this.quickMatch();
        else if (this.menuIndex === 1)
          this.connectThen(() =>
            online.send({ t: 'create', name: displayName(), char: 'standard' }),
          );
        else if (this.menuIndex === 2) this.mode = 'join';
        else if (this.menuIndex === 3) fadeTo(this, 'NameEntry', { next: 'Online' });
        else fadeTo(this, 'Title');
      } else if (k === 'Escape') fadeTo(this, 'Title');
    } else if (this.mode === 'join') {
      if (k === 'Escape') this.mode = 'menu';
      else if (k === 'Backspace') this.code = this.code.slice(0, -1);
      else if (/^[a-z]$/i.test(k) && this.code.length < 4) this.code += k.toUpperCase();
      else if (k === 'Enter' && this.code.length === 4)
        this.connectThen(() =>
          online.send({ t: 'join', code: this.code, name: displayName(), char: 'sidequest' }),
        );
    } else if (this.mode === 'lobby') {
      const me = this.myPlayer();
      const l = online.lobby as LobbyState;
      if (k === 'Escape') {
        online.leave();
        this.mode = 'menu';
      } else if (
        me &&
        !me.ready &&
        (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'a' || k === 'd')
      ) {
        const i = CHARACTER_IDS.indexOf(me.char as (typeof CHARACTER_IDS)[number]);
        const d = k === 'ArrowLeft' || k === 'a' ? -1 : 1;
        this.pick({ char: CHARACTER_IDS[(i + d + CHARACTER_IDS.length) % CHARACTER_IDS.length] });
      } else if (
        l.you === 0 &&
        me &&
        !me.ready &&
        (k === 'ArrowUp' || k === 'ArrowDown' || k === 'w' || k === 's')
      ) {
        const i = STAGES.indexOf(l.stage);
        const d = k === 'ArrowUp' || k === 'w' ? -1 : 1;
        this.pick({ stage: STAGES[(i + d + STAGES.length) % STAGES.length] });
      } else if (k === 'Enter' && me) this.pick({ ready: !me.ready });
    }
    this.render();
  }

  private render(): void {
    const mine = this.myPlayer();
    if (mine) padHost.setCharacter(mine.char);
    if (this.mode === 'quick') padHost.setCharacter(savedChar());
    this.ui.forEach((o) => o.destroy());
    this.ui = [];
    const cx = GAME_WIDTH / 2;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.ui.push(o), o);
    add(this.add.rectangle(cx, GAME_HEIGHT / 2, 760, 420, 0x0a0614, 0.85).setDepth(49));
    if (this.mode !== 'quick' && this.mode !== 'matched')
      add(
        addTitle(this, cx, 90, 'PLAY ONLINE', 44, GRADIENTS.lake, { stroke: '#2a1550' })
          .setOrigin(0.5)
          .setDepth(50),
      );
    const txt = (x: number, y: number, s: string, size = 18, color = '#fff3d6') =>
      add(
        addText(this, x, y, s, {
          fontSize: `${size}px`,
          color,
          stroke: '#000000',
          strokeThickness: 4,
        })
          .setOrigin(0.5)
          .setDepth(50),
      );

    const portrait = (id: string, x: number, y: number, scale: number, flip = false) => {
      if (this.textures.exists(portraitKey(id)))
        add(
          this.add
            .image(x, y, portraitKey(id))
            .setOrigin(0.5, 1)
            .setScale(scale)
            .setFlipX(flip)
            .setDepth(50),
        );
    };

    if (this.mode === 'matched' && this.matched) {
      const s = this.matched;
      const me = s.you;
      const them = (1 - me) as 0 | 1;
      add(addTitle(this, cx, 140, 'MATCHED!', 40, GRADIENTS.gold).setOrigin(0.5).setDepth(51));
      for (const [slot, x, flip] of [
        [me, cx - 210, false],
        [them, cx + 210, true],
      ] as const) {
        const look = lookFor(s.chars[slot]);
        portrait(s.chars[slot], x, 380, 1.0, flip);
        txt(x, 400, slot === me ? `${s.names[slot]} (YOU)` : s.names[slot], 20);
        txt(x, 426, look.name, 14, look.css ?? '#ffffff');
      }
      txt(cx, 230, `VS ${s.names[them]}`, 26, '#ff8a8a');
      txt(cx, 315, String(this.count), 64, '#ffd23f');
      txt(cx, 460, `STAGE: ${STAGE_LOOKS[s.stage]?.name ?? s.stage}`, 15, '#9fe0ff');
    } else if (this.mode === 'quick') {
      const q = online.quick;
      add(
        addTitle(this, cx, 90, 'QUICK MATCH', 40, GRADIENTS.lake, { stroke: '#2a1550' })
          .setOrigin(0.5)
          .setDepth(51),
      );
      const myChar = savedChar();
      const look = lookFor(myChar);
      const lx = cx - 210;
      txt(lx, 150, `${displayName()} (YOU)`, 18);
      portrait(myChar, lx, 380, 0.9);
      txt(lx, 400, `◀ ${look.name} ▶`, 15, look.css ?? '#ffffff');
      const meQ = q?.players.find((p) => p.id === q.you);
      const dots = '.'.repeat(this.dots);
      txt(
        lx,
        430,
        !q
          ? `JOINING${dots}`
          : meQ?.status === 'cpu'
            ? 'FIGHTING CPU'
            : `WAITING FOR OPPONENT${dots}`,
        14,
        '#7fffd4',
      );
      const rx = cx + 190;
      const ps = q?.players ?? [];
      txt(rx, 150, `IN THE LOBBY (${ps.length})`, 16, '#ffd23f');
      add(this.add.rectangle(rx, 168, 330, 2, 0x4e2a84).setDepth(50));
      const shown = ps.slice(0, 8);
      shown.forEach((p, i) => {
        const y = 190 + i * 30;
        const l = lookFor(p.char);
        const status =
          p.status === 'playing' ? `VS ${p.vs ?? '?'}` : p.status === 'cpu' ? 'VS CPU' : 'WAITING';
        const row = (x: number, t: string, color: string, ox: number) =>
          add(
            addText(this, x, y, t, {
              fontSize: '13px',
              color,
              stroke: '#000000',
              strokeThickness: 3,
            })
              .setOrigin(ox, 0.5)
              .setDepth(50),
          );
        row(
          rx - 160,
          `${p.name}${p.id === q?.you ? ' *' : ''}`,
          p.id === q?.you ? '#9fe0ff' : '#fff3d6',
          0,
        );
        row(rx - 20, l.name.replace('THE ', ''), l.css ?? '#ffffff', 0.5);
        row(
          rx + 160,
          status,
          p.status === 'waiting' ? '#7fffd4' : p.status === 'cpu' ? '#cbb8ff' : '#ff8a8a',
          1,
        );
      });
      if (ps.length > shown.length)
        txt(rx, 190 + 8 * 30, `+${ps.length - shown.length} MORE`, 12, '#9a8cc0');
      txt(cx, 470, '←/→ LIFE  ·  ENTER: FIGHT CPU WHILE WAITING  ·  ESC: LEAVE', 12, '#cbb8ff');
      txt(cx, 120, 'RANDOM OPPONENT · RANDOM STAGE · YOU KEEP YOUR LIFE', 11, '#9a8cc0');
    } else if (this.mode === 'menu') {
      MENU.map((s, i) => (i === 3 ? `CHANGE NAME (${displayName()})` : s)).forEach((s, i) =>
        txt(
          cx,
          170 + i * 42,
          (i === this.menuIndex ? '▶ ' : '  ') + s,
          i === this.menuIndex ? 26 : 21,
          i === this.menuIndex ? '#9fe0ff' : i === 0 ? '#ffd23f' : '#fff3d6',
        ),
      );
      txt(cx, 390, `PLAYING AS ${displayName()}  ·  ↑/↓ CHOOSE  ·  ENTER`, 13, '#cbb8ff');
    } else if (this.mode === 'join') {
      txt(cx, 180, 'ENTER THE ROOM CODE', 22);
      txt(cx, 250, (this.code + '____').slice(0, 4).split('').join(' '), 48, '#7fffd4');
      txt(cx, 330, 'A–Z  ·  ENTER: JOIN  ·  ESC: BACK', 13, '#cbb8ff');
    } else {
      const l = online.lobby;
      if (l) {
        txt(cx, 140, `ROOM CODE  ${l.code}`, 30, '#7fffd4');
        txt(cx, 172, 'share this code · the other player picks JOIN ROOM', 12, '#cbb8ff');
        l.players.forEach((p, slot) => {
          const x = cx + (slot === 0 ? -190 : 190);
          if (!p) {
            txt(x, 290, 'WAITING FOR\nPLAYER 2...', 18, '#9a8cc0');
            return;
          }
          const look = lookFor(p.char);
          if (this.textures.exists(portraitKey(p.char)))
            add(
              this.add
                .image(x, 380, portraitKey(p.char))
                .setOrigin(0.5, 1)
                .setScale(0.66)
                .setDepth(50),
            );
          txt(
            x,
            210,
            `${p.name}${slot === l.you ? ' (YOU)' : ''}${slot === 0 ? ' · HOST' : ''}`,
            16,
          );
          txt(x, 400, `◀ ${look.name} ▶`, 13, look.css ?? '#ffffff');
          txt(x, 422, p.ready ? 'READY!' : 'NOT READY', 14, p.ready ? '#39ff88' : '#ff8a8a');
        });
        txt(cx, 290, `STAGE\n${STAGE_LOOKS[l.stage]?.name ?? l.stage}`, 14, '#ffd23f');
        txt(
          cx,
          470,
          `←/→ LIFE${l.you === 0 ? '  ·  ↑/↓ STAGE' : ''}  ·  ENTER: READY  ·  ESC: LEAVE`,
          12,
          '#cbb8ff',
        );
      }
    }
    if (this.message) txt(cx, 500, this.message, 14, '#ff8a8a');
  }

  update(time: number, delta: number): void {
    this.backdrop?.update(time, delta);
  }
}
