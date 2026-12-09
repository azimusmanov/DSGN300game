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
import { online, type LobbyState } from '../net/online';
import { displayName } from '../settings';
import type { FightConfig } from './Fight';

const STAGES = ['show', 'odyssey', 'office', 'stoop', 'deathrace'];

/**
 * PLAY ONLINE: create a room (get a 4-letter code) or join one, then a lobby where each
 * player picks a life (←/→), the host picks the stage (↑/↓), and both press ENTER to ready.
 */
export class OnlineScene extends Phaser.Scene {
  private backdrop?: Backdrop;
  private ui: Phaser.GameObjects.GameObject[] = [];
  private mode: 'menu' | 'join' | 'lobby' = 'menu';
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
    online.onStart = (s) => {
      const cfg: FightConfig = {
        player: s.chars[0],
        bot: s.chars[1],
        difficulty: 'normal',
        stage: s.stage,
        mode: 'online',
      };
      fadeTo(this, 'Fight', cfg);
    };
    online.onLeft = undefined;
    if (online.lobby) this.mode = 'lobby'; // back from a match
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => this.key(e));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      online.onLobby = undefined;
    });
    this.render();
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
    if (this.mode === 'menu') {
      if (k === 'ArrowUp' || k === 'ArrowDown')
        this.menuIndex = (this.menuIndex + (k === 'ArrowUp' ? 3 : 1)) % 4;
      else if (k === 'Enter') {
        if (this.menuIndex === 0)
          this.connectThen(() =>
            online.send({ t: 'create', name: displayName(), char: 'standard' }),
          );
        else if (this.menuIndex === 1) this.mode = 'join';
        else if (this.menuIndex === 2) fadeTo(this, 'NameEntry', { next: 'Online' });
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
    this.ui.forEach((o) => o.destroy());
    this.ui = [];
    const cx = GAME_WIDTH / 2;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.ui.push(o), o);
    add(this.add.rectangle(cx, GAME_HEIGHT / 2, 760, 420, 0x0a0614, 0.85).setDepth(49));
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

    if (this.mode === 'menu') {
      ['CREATE ROOM', 'JOIN ROOM', `CHANGE NAME (${displayName()})`, 'BACK'].forEach((s, i) =>
        txt(
          cx,
          180 + i * 44,
          (i === this.menuIndex ? '▶ ' : '  ') + s,
          i === this.menuIndex ? 28 : 24,
          i === this.menuIndex ? '#9fe0ff' : '#fff3d6',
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
