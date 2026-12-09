import Phaser from 'phaser';
import type { InputFrame, MatchEvent, MatchState } from '@three-lives/engine';
import {
  activeHitbox,
  bodyRect,
  createMatch,
  getCharacterStats,
  NEUTRAL_INPUT,
  step,
  TICK_MS,
} from '@three-lives/engine';
import {
  DEBUG,
  DEV_MODE,
  DEV_P1,
  DEV_P2,
  DEV_QUICK,
  DEV_QUICK_LOSE,
  DEV_STAGE,
  GAME_HEIGHT,
  GAME_WIDTH,
} from '../config';
import { BotInput, type BotDifficulty } from '../input/bot';
import { KeyboardInput, PLAYER_KEYS } from '../input/keyboard';
import { ShowcaseDirector } from '../input/script';
import { addScreenOverlays, createBackdrop, type Backdrop } from '../render/stages';
import { DRAW_LINE, lookFor } from '../render/characterLook';
import { Effects } from '../render/effects';
import { FighterSprite } from '../render/fighterSprite';
import { ProjectileView } from '../render/projectiles';
import { PickupView } from '../render/pickups';
import { audio, STAGE_AMBIENCE } from '../render/audio';
import { padHost } from '../net/pad';
import { spriteKey } from '../render/spriteManifest';
import { displayName, loadSettings } from '../settings';
import { POWERUP_ITEMS } from '@three-lives/engine';
import { Hud } from '../render/hud';
import { addText, addTitle, GRADIENTS } from '../render/text';
import { fadeIn, fadeTo } from '../render/transition';
import { addControlsOverlay, PHONE_OK } from '../render/controls';
import { online } from '../net/online';
import { addFightQr } from '../render/fightQr';
import { devOverlays } from '../render/devOverlays';
import { touch } from '../input/touch';

/** Never run more than this many sim ticks in one render frame (e.g. after a tab switch). */
const MAX_STEPS_PER_FRAME = 4;

/** vsCpu = the real game. The rest are dev-mode tools (see DevMenu). */
export type FightMode = 'vsCpu' | 'cpuVsCpu' | 'showcase' | 'viewer' | 'online';

export interface FightConfig {
  player: string;
  bot: string;
  difficulty: BotDifficulty;
  stage: string;
  mode?: FightMode;
  /** Dev hotkeys (pause, frame-step, speed, hitboxes) and ESC returns to the dev menu. */
  dev?: boolean;
  /** Dev menu 'Ending' shortcut: player 1 has already won; go straight to the win screen. */
  autoWin?: boolean;
  /** A CPU fight while waiting in the QUICK MATCH lobby: a match found jumps straight to it. */
  quickWait?: boolean;
}

const DEFAULT_CONFIG: FightConfig = {
  player: DEV_P1 ?? 'sidequest',
  bot: DEV_P2 ?? 'pioneer',
  difficulty: 'normal',
  stage: DEV_STAGE ?? 'odyssey',
  ...(DEV_MODE === 'cpuVsCpu' ? { mode: 'cpuVsCpu' as const } : {}),
};

/**
 * You vs the CPU.
 *
 * The loop: Phaser calls update() at the display's refresh rate (60, 120, ...).
 * We bank the elapsed time and run the engine in fixed 1/60 s ticks, so the
 * game plays at the same speed on every machine. Each tick: read keyboard +
 * bot → step() → collect events. Then draw. Rendering only reads state.
 */
export class FightScene extends Phaser.Scene {
  private cfg: FightConfig = DEFAULT_CONFIG;
  private netText?: Phaser.GameObjects.Text;
  private waitFrames = 0;
  private state!: MatchState;
  private keyboard!: KeyboardInput;
  private bot!: BotInput;
  private views!: [FighterSprite, FighterSprite];
  private backdrop!: Backdrop;
  private effects!: Effects;
  private hud!: Hud;
  private projectileView!: ProjectileView;
  private pickupView!: PickupView;
  private names: [string, string] = ['YOU', 'CPU'];
  private settings = loadSettings();
  private accumulator = 0;
  private resultShown = false;
  private debugGfx?: Phaser.GameObjects.Graphics;
  private debugText?: Phaser.GameObjects.Text;
  private engineErrorLogged = false;
  // Dev mode
  private bot2?: BotInput;
  private director?: ShowcaseDirector;
  private paused = false;
  private stepOnce = false;
  private speed = 1;
  private showDebug = DEBUG;
  private devText?: Phaser.GameObjects.Text;

  constructor() {
    super('Fight');
  }

  init(data: Partial<FightConfig>): void {
    this.cfg = { ...DEFAULT_CONFIG, ...(data ?? {}) };
  }

  create(): void {
    fadeIn(this);
    const mode = this.cfg.mode ?? 'vsCpu';
    this.settings = loadSettings();
    this.state = this.newMatch();
    // Dev check: ?pickup=<id> drops that power-up onto P1 at the start (offline only).
    const forced = new URLSearchParams(location.search).get('pickup');
    if (forced && this.cfg.mode !== 'online' && POWERUP_ITEMS[forced]) {
      const p1 = this.state.fighters[0];
      this.state.pickups = [
        { id: 9999, kind: forced, x: p1.x + 70, y: p1.y, vy: 0, grounded: true, age: 0 },
      ];
    }
    if (this.cfg.autoWin) {
      // Skip the fight: P1 has won the match (the win screen and ending play as usual).
      const s = this.state;
      s.fighters[1].hp = 0;
      s.fighters[1].state = 'ko';
      s.fighters[0].state = 'victory';
      s.wins = [s.rules.roundsToWin, 0];
      s.roundWinner = 0;
      s.matchWinner = 0;
      s.phase = 'matchEnd';
      s.events = [];
    }
    this.accumulator = 0;
    this.resultShown = false;
    this.paused = false;
    this.speed = 1;
    this.showDebug = DEBUG || mode === 'showcase';
    this.bot2 = mode === 'cpuVsCpu' ? new BotInput(0, this.cfg.difficulty) : undefined;
    this.director = mode === 'showcase' ? new ShowcaseDirector() : undefined;
    const level = this.cfg.difficulty.toUpperCase();
    this.names =
      mode === 'cpuVsCpu'
        ? [`CPU 1 (${level})`, `CPU 2 (${level})`]
        : mode === 'showcase'
          ? ['P1', 'P2']
          : [displayName(), `CPU (${level})`];
    if (mode === 'online' && online.start) {
      const you = online.start.you;
      this.names = [...online.start.names] as [string, string];
      this.names[you] = `${this.names[you]} (YOU)`;
    }
    const tags: [string, string] =
      mode === 'online' && online.start
        ? online.start.you === 0
          ? ['YOU', online.start.names[1]]
          : [online.start.names[0], 'YOU']
        : mode === 'cpuVsCpu'
          ? ['CPU 1', 'CPU 2']
          : mode === 'showcase'
            ? ['P1', 'P2']
            : [displayName(), 'CPU'];

    this.backdrop = createBackdrop(this, this.state.stage);
    addScreenOverlays(this);
    this.effects = new Effects(this);
    this.keyboard = new KeyboardInput(this, PLAYER_KEYS);
    this.bot = new BotInput(1, this.cfg.difficulty);
    this.views = [
      new FighterSprite(this, this.state.fighters[0], this.effects, tags[0]),
      new FighterSprite(this, this.state.fighters[1], this.effects, tags[1]),
    ];
    padHost.setCharacter(
      mode === 'online' && online.start ? online.start.chars[online.start.you] : this.cfg.player,
    );
    this.hud = new Hud(this, this.state, this.names, this.localSlot());
    if (this.cfg.quickWait) this.watchForMatch();
    touch.setCharacter(
      mode === 'online' && online.start ? online.start.chars[online.start.you] : this.cfg.player,
    );
    this.events.once('shutdown', () => touch.setMode('menu'));
    if (loadSettings().fightQr && !devOverlays.qrOn()) addFightQr(this);
    // C / TAB: pause the fight and show the controls (the sim stops while it's open).
    addControlsOverlay(this, {
      title: 'PAUSED',
      button: false,
      // ESC: pause menu (online can't pause: controls + Quit only). Gone once the match ends.
      menu: () => {
        if (this.resultShown || this.state.phase === 'matchEnd') return [];
        const quit = {
          label: 'QUIT TO MENU',
          run: () => {
            if (this.cfg.mode === 'online') online.leave();
            fadeTo(this, this.cfg.dev ? 'DevMenu' : this.cfg.quickWait ? 'Online' : 'Title');
          },
        };
        if (this.cfg.mode === 'online') return [quit];
        return [
          { label: 'RESUME', run: () => {} },
          { label: 'RESTART', run: () => this.scene.restart(this.cfg) },
          ...(PHONE_OK
            ? [{ label: 'PHONE', run: () => padHost.showOverlay(), keepOpen: true }]
            : []),
          quit,
        ];
      },
      onToggle: (open) => {
        // Online: the match can't pause (the other player keeps going); just show controls.
        if (this.cfg.mode === 'online') return;
        this.paused = open;
        this.accumulator = 0;
      },
    });
    this.projectileView = new ProjectileView(this);
    this.pickupView = new PickupView(this);
    // Each stage has its own music (a track is picked per match) and a calm ambience loop.
    audio.music(this, audio.stageTrack(this.state.stage.id));
    audio.ambience(this, STAGE_AMBIENCE[this.state.stage.id] ?? null);
    audio.duck(this, false);
    // The match's first ROUND 1 comes from createMatch (no step event), so announce it here.
    if (this.cfg.mode !== 'showcase' && !this.cfg.autoWin) audio.voice(this, 'round1');

    addText(
      this,
      GAME_WIDTH / 2,
      GAME_HEIGHT - 8,
      'MOVE A/D · JUMP W · BLOCK S · PUNCH F · KICK G · SPECIAL H · ESC / C: PAUSE · M MUTE',
      {
        fontSize: '12px',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 3,
      },
    )
      .setOrigin(0.5, 1)
      .setDepth(60)
      .setAlpha(0.85);

    this.debugGfx = this.add.graphics().setDepth(100);
    this.debugText = addText(this, 8, 440, '', { fontSize: '12px', color: '#00ff88' }).setDepth(
      100,
    );

    if (this.cfg.dev) this.setupDevKeys();
    if (mode === 'online') this.setupOnline();
    else
      this.input.keyboard?.on('keydown-ESC', () =>
        fadeTo(this, this.cfg.dev ? 'DevMenu' : 'Title'),
      );
    // Dev/test hook: where the fighters are (read-only).
    (window as unknown as Record<string, unknown>).__fight = () => ({
      x: this.state.fighters.map((f) => Math.round(f.x)),
      states: this.state.fighters.map((f) => f.state),
      hp: this.state.fighters.map((f) => f.hp),
    });
    this.renderState();
  }

  /** The slot the person at this screen plays (null when only CPUs fight). */
  private localSlot(): 0 | 1 | null {
    const mode = this.cfg.mode ?? 'vsCpu';
    if (mode === 'online') return online.start?.you ?? 0;
    return mode === 'vsCpu' ? 0 : null;
  }

  /** Online: ESC leaves the room, the other player leaving ends the match, ping shown. */
  /** CPU fight while in the QUICK MATCH queue: when the server pairs us, go to the match. */
  private watchForMatch(): void {
    const banner = addText(
      this,
      GAME_WIDTH / 2,
      GAME_HEIGHT - 44,
      'IN QUICK MATCH QUEUE · A MATCH FOUND STARTS RIGHT AWAY',
      {
        fontSize: '12px',
        color: '#7fffd4',
        stroke: '#000000',
        strokeThickness: 3,
      },
    )
      .setOrigin(0.5)
      .setDepth(60);
    let going = false;
    online.onStart = (s) => {
      if (going || !s.quick) return;
      going = true;
      banner.setText('OPPONENT FOUND!').setFontSize(22).setColor('#ffd23f');
      this.time.delayedCall(700, () => fadeTo(this, 'Online'));
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (!going) online.onStart = undefined;
    });
    // Paired during the fade in: go now.
    if (online.start?.quick) online.onStart(online.start);
  }

  private setupOnline(): void {
    this.netText = addText(this, GAME_WIDTH - 8, GAME_HEIGHT - 24, '', {
      fontSize: '12px',
      color: '#9fe0ff',
      stroke: '#000000',
      strokeThickness: 3,
    })
      .setOrigin(1, 1)
      .setDepth(100);
    this.input.keyboard?.on('keydown-ESC', () => {
      online.leave();
      fadeTo(this, 'Title');
    });
    online.onLeft = () => {
      if (this.resultShown) return;
      this.resultShown = true;
      if (online.start?.quick) online.backToLobby();
      addTitle(this, GAME_WIDTH / 2, 250, 'OPPONENT LEFT', 40, GRADIENTS.red)
        .setOrigin(0.5)
        .setDepth(90);
      this.time.delayedCall(2200, () => fadeTo(this, 'Online'));
    };
    const ping = this.time.addEvent({
      delay: 2000,
      loop: true,
      callback: () => {
        online.ping();
        // Slot 0 reports the score for the admin LIVE MATCHES view (read-only, server side).
        if (online.start?.you === 0) {
          const s = this.state;
          online.send({
            t: 'stat',
            round: s.round,
            wins: s.wins,
            hp: s.fighters.map((f) => Math.ceil(f.hp)),
            maxHp: s.fighters.map((f) => getCharacterStats(f.characterId).maxHp),
            timer: Math.ceil(s.timer / 60),
            phase: s.phase,
          });
        }
      },
    });
    // Dev check that both screens stay in sync: same tick → same positions and HP.
    (window as unknown as Record<string, unknown>).__net = () => ({
      tick: this.state.tick,
      hp: this.state.fighters.map((f) => f.hp),
      x: this.state.fighters.map((f) => Math.round(f.x * 100) / 100),
      phase: this.state.phase,
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      ping.remove();
      online.onLeft = undefined;
    });
  }

  /**
   * Online lockstep: every 1/60 s of real time, schedule this player's input
   * (INPUT_DELAY frames ahead); step the engine only for frames where both
   * players' inputs have arrived. Same seed + same inputs = same match on both screens.
   */
  private updateOnline(delta: number, human: InputFrame): void {
    this.accumulator += Math.min(delta, 250);
    while (this.accumulator >= TICK_MS) {
      online.pushLocal(human, this.state.tick);
      this.accumulator -= TICK_MS;
    }
    let steps = 0;
    let inputs = online.inputsFor(this.state.tick);
    while (inputs && steps < MAX_STEPS_PER_FRAME * 2) {
      this.safeStep(inputs);
      steps++;
      inputs = online.inputsFor(this.state.tick);
    }
    this.waitFrames = steps === 0 ? this.waitFrames + 1 : 0;
    this.netText?.setText(
      `${online.pingMs} ms${this.waitFrames > 20 ? '  ·  WAITING FOR OPPONENT...' : ''}`,
    );
  }

  private newMatch(): MatchState {
    if (this.cfg.mode === 'online' && online.start) {
      // Both players must build the exact same match: shared seed, fixed power-up settings.
      return createMatch({
        p1: online.start.chars[0],
        p2: online.start.chars[1],
        stageId: online.start.stage,
        seed: online.start.seed,
        powerups: true,
        powerupFrequency: 'normal',
      });
    }
    const m = createMatch({
      p1: this.cfg.player,
      p2: this.cfg.bot,
      stageId: this.cfg.stage,
      skipIntro: this.cfg.mode === 'showcase',
      // Options menu: power-ups on/off and drop rate (the showcase stays scripted, no drops).
      powerups: this.cfg.mode !== 'showcase' && this.settings.powerups,
      powerupFrequency: this.settings.frequency,
    });
    if (DEV_QUICK_LOSE) {
      m.rules = { ...m.rules, roundsToWin: 1, maxRounds: 1 };
      m.fighters[0].hp = 1;
      m.fighters[0].x = 430;
      m.fighters[1].x = 520;
    }
    if (DEV_QUICK) {
      m.rules = { ...m.rules, roundsToWin: 1, maxRounds: 1 };
      // Demo preview: P1 wins with the first clean hit.
      m.fighters[0].hp = 40;
      m.fighters[1].hp = 1;
      m.fighters[0].x = 430;
      m.fighters[1].x = 520;
    }
    return m;
  }

  update(time: number, delta: number): void {
    // Touch devices: fight controls while playing; d-pad + OK for pause / result screens.
    touch.setMode(
      !this.paused &&
        !this.resultShown &&
        this.state.phase !== 'matchEnd' &&
        this.localSlot() !== null
        ? 'fight'
        : 'menu',
    );
    // Clamp delta so a long pause (tab hidden) doesn't fast-forward the match.
    if (!this.paused) this.accumulator += Math.min(delta, 250) * this.speed;
    if (this.paused && this.stepOnce) {
      this.accumulator = TICK_MS;
      this.stepOnce = false;
    }
    const human: InputFrame = this.keyboard.read();
    if (this.cfg.mode === 'online') {
      this.updateOnline(delta, human);
      this.backdrop.update(time, delta);
      this.renderState(time);
      if (this.state.phase === 'matchEnd' && !this.resultShown) this.showResult();
      return;
    }

    let steps = 0;
    while (this.accumulator >= TICK_MS && steps < MAX_STEPS_PER_FRAME * Math.max(1, this.speed)) {
      this.safeStep(this.readInputs(human));
      this.accumulator -= TICK_MS;
      steps++;
    }
    if (steps >= MAX_STEPS_PER_FRAME * Math.max(1, this.speed)) this.accumulator = 0; // drop backlog

    this.backdrop.update(time, delta);
    this.renderState(time);
    if (this.state.phase === 'matchEnd' && !this.resultShown) this.showResult();
  }

  /** Who controls each slot depends on the mode. The engine can't tell the difference. */
  private readInputs(human: InputFrame): [InputFrame, InputFrame] {
    try {
      if (this.director) {
        if (this.director.wantsReset) {
          // Each showcase round starts fresh, from the spawn points.
          this.state = this.newMatch();
          this.director.wantsReset = false;
        }
        return this.director.read(this.state);
      }
      // The bots read the state every tick, just like a player watching the screen.
      const p1 = this.bot2 ? this.bot2.read(this.state) : human;
      // ?quick=1 demo preview: the CPU stands still so the win is guaranteed.
      return [p1, DEV_QUICK ? { ...NEUTRAL_INPUT } : this.bot.read(this.state)];
    } catch (err) {
      console.error('[fight] input source failed; standing still', err);
      return [{ ...NEUTRAL_INPUT }, { ...NEUTRAL_INPUT }];
    }
  }

  private setupDevKeys(): void {
    const kb = this.input.keyboard;
    this.devText = addText(this, GAME_WIDTH / 2, 96, '', {
      fontSize: '16px',
      fontStyle: 'bold',
      color: '#7fdc9a',
      stroke: '#000000',
      strokeThickness: 4,
    })
      .setOrigin(0.5, 0)
      .setDepth(100);
    kb?.on('keydown-P', () => (this.paused = !this.paused));
    kb?.on('keydown-PERIOD', () => {
      this.paused = true;
      this.stepOnce = true;
    });
    kb?.on('keydown-ONE', () => (this.speed = 0.25));
    kb?.on('keydown-TWO', () => (this.speed = 0.5));
    kb?.on('keydown-THREE', () => (this.speed = 1));
    kb?.on('keydown-FOUR', () => (this.speed = 2));
    kb?.on('keydown-H', () => (this.showDebug = !this.showDebug));
    kb?.on('keydown-R', () => this.scene.restart(this.cfg));
  }

  /** If the engine ever throws, keep the last good state instead of killing the demo. */
  private safeStep(inputs: [InputFrame, InputFrame]): void {
    try {
      this.state = step(this.state, inputs);
      for (const ev of this.state.events) this.onEvent(ev);
      // IAMTHEMUSIC has no spawn event: strum when the move starts.
      for (const f of this.state.fighters)
        if (
          f.state === 'attack' &&
          f.stateFrame === 0 &&
          f.move === 'special2' &&
          f.characterId === 'sidequest'
        )
          audio.sfx(this, 'guitar');
    } catch (err) {
      if (!this.engineErrorLogged) {
        console.error('[fight] engine step failed; holding last good state', err);
        this.engineErrorLogged = true;
      }
    }
  }

  private onEvent(ev: MatchEvent): void {
    switch (ev.type) {
      case 'hit': {
        const heavy = ev.knockdown || ev.damage >= 8;
        this.effects.hitSpark(ev.x, ev.y, heavy);
        this.effects.shake(heavy ? 'heavy' : 'light');
        this.views[ev.attacker === 0 ? 1 : 0].flash();
        if (ev.combo >= 2) this.effects.comboText(ev.x, ev.y, ev.combo);
        audio.sfx(this, heavy ? 'kick' : 'punch');
        audio.hitYell(this, ev.knockdown);
        break;
      }
      case 'block':
        this.effects.blockSpark(ev.x, ev.y);
        audio.sfx(this, 'block', 0.8);
        break;
      case 'ko':
        this.effects.flashScreen();
        this.effects.shake('heavy');
        audio.voice(this, 'ko');
        break;
      case 'roundStart':
        audio.voice(
          this,
          ev.round >= this.state.rules.maxRounds ? 'round3' : ev.round === 2 ? 'round2' : 'round1',
        );
        break;
      case 'fight':
        audio.voice(this, 'fight');
        audio.duck(this, false);
        break;
      case 'roundEnd':
        audio.duck(this, true);
        break;
      case 'timeout':
        audio.voice(this, 'time');
        break;
      case 'spawn': {
        const who = this.state.fighters[ev.owner].characterId;
        if (who === 'pioneer' && ev.move === 'special1') audio.sfx(this, 'zap');
        else if (who === 'sidequest' && ev.move === 'special1') {
          audio.sfx(this, 'throw', 0.7);
          audio.sfx(this, 'beep', 0.6);
        } else if (who === 'standard') audio.sfx(this, 'throw');
        break;
      }
      case 'pickupSpawn':
        audio.powerupDrop(this);
        break;
      case 'pickup': {
        const item = POWERUP_ITEMS[ev.kind];
        audio.powerup(this, ev.kind);
        if (item?.bad) this.effects.labelText(ev.x, ev.y - 100, item.label, '#ff5a6e');
        else if (item) this.effects.labelText(ev.x, ev.y - 30, `${item.name}! ${item.label}`);
        if (item?.effect.type === 'shockwave') {
          audio.sfx(this, 'boom', 0.7);
          this.effects.shockRing(
            this.state.fighters[ev.slot].x,
            this.state.fighters[ev.slot].y - 30,
          );
          this.effects.shake('heavy');
        }
        break;
      }
      case 'strike': {
        const who = this.state.fighters[ev.owner].characterId;
        if (who === 'sidequest') audio.sfx(this, 'boom');
        else if (who === 'pioneer') audio.sfx(this, 'cash');
        break;
      }
      default:
        break;
    }
  }

  private renderState(time = 0): void {
    this.views[0].update(this.state.fighters[0], time);
    this.views[1].update(this.state.fighters[1], time);
    this.projectileView.update(this.state);
    this.pickupView.update(this.state);
    this.hud.update(this.state, this.names);

    if (this.devText) {
      const caption = this.director?.caption ?? '';
      const status = [
        this.paused ? 'PAUSED (. = step)' : '',
        this.speed !== 1 ? `${this.speed}x` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      this.devText.setText([caption, status].filter(Boolean).join('\n'));
    }
    if (this.director) {
      // Showcase never ends: top up HP and the clock.
      for (const f of this.state.fighters) if (f.hp < f.maxHp * 0.4) f.hp = f.maxHp;
      this.state.timer = this.state.rules.roundSeconds * 60;
    }

    this.debugGfx?.clear();
    this.debugText?.setText('');
    if (this.showDebug && this.debugGfx && this.debugText) {
      const g = this.debugGfx;
      for (const f of this.state.fighters) {
        const r = bodyRect(f);
        g.lineStyle(1, 0x00ff88, 1).strokeRect(r.x, r.y, r.w, r.h);
        const hb = activeHitbox(f);
        if (hb) g.lineStyle(2, 0xff0044, 1).strokeRect(hb.x, hb.y, hb.w, hb.h);
        g.fillStyle(0xffff00, 1).fillCircle(f.x, f.y, 3);
      }
      const line = (i: 0 | 1) => {
        const f = this.state.fighters[i];
        return `P${i + 1} ${f.state.padEnd(9)}${(f.move ?? '').padEnd(6)} f${String(f.stateFrame).padStart(3)} x${f.x.toFixed(0)} y${f.y.toFixed(0)} hp${f.hp} stun${f.stun} inv${f.invuln}`;
      };
      this.debugText.setText(
        `tick ${this.state.tick} ${this.state.phase} hitstop ${this.state.hitstop} fps ${this.game.loop.actualFps.toFixed(0)}\n${line(0)}\n${line(1)}`,
      );
    }
  }

  /** Match over: winner's life message, then rematch or menu. */
  /**
   * Match over: the stage fades to black and a glowing Northwestern-purple N, cap & gown
   * and diploma fade in (Azim graduates, whichever life wins), then the result panel.
   */
  private showResult(): void {
    this.resultShown = true;
    // Match over: the stage loop and its ambience fade out; the calm menu loop takes over.
    audio.ambience(this, null);
    audio.lobbyMusic(this);
    const cx = GAME_WIDTH / 2;
    const NU = 0x4e2a84;
    const black = this.add
      .rectangle(cx, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 1)
      .setDepth(64)
      .setAlpha(0);
    this.tweens.add({ targets: black, alpha: 0.94, duration: 900, ease: 'Sine.easeInOut' });
    const w = this.state.matchWinner;
    const winner = w === 0 || w === 1 ? this.state.fighters[w] : null;
    const rnd = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
    const float = (
      o: Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject,
      k = 1,
    ) =>
      this.tweens.add({
        targets: o,
        y: `+=${rnd(10, 18) * k}`,
        x: `+=${rnd(-10, 10) * k}`,
        angle: rnd(-5, 5),
        duration: rnd(1900, 3200),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });

    // The winning life in its victory pose, glowing Northwestern purple.
    const pose: Phaser.GameObjects.Image[] = [];
    if (winner) {
      const key = spriteKey(winner.characterId, 'victory');
      const k = this.textures.exists(key) ? key : spriteKey(winner.characterId, 'idle');
      if (this.textures.exists(k)) {
        const halo = this.add
          .circle(cx, 400, 120, 0x9b6bff, 0.18)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(65)
          .setAlpha(0);
        const glow = this.add
          .image(cx, 520, k, 0)
          .setOrigin(0.5, 1)
          .setScale(2.45)
          .setTintFill(0xa77bff)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(65)
          .setAlpha(0);
        const hero = this.add
          .image(cx, 520, k, 0)
          .setOrigin(0.5, 1)
          .setScale(2.3)
          .setDepth(66)
          .setAlpha(0);
        this.tweens.add({ targets: [hero, halo], alpha: 1, delay: 500, duration: 700 });
        this.tweens.add({ targets: glow, alpha: 0.55, delay: 500, duration: 700 });
        this.tweens.add({
          targets: [glow, halo],
          scale: '*=1.06',
          duration: 1500,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        pose.push(halo as unknown as Phaser.GameObjects.Image, glow, hero);
      }
    }

    // Everything falls in from the sky, lands softly, then keeps floating: the shared
    // Northwestern pieces (N biggest) plus three things from the winning life.
    const items: (Phaser.GameObjects.Image | Phaser.GameObjects.Text | Phaser.GameObjects.Arc)[] =
      [];
    const fx: Phaser.GameObjects.GameObject[] = [];
    const life = winner?.characterId ?? 'standard';
    const unique: Record<string, [string, number][]> = {
      standard: [
        ['win-ring', 0.75],
        ['win-keys', 0.85],
        ['win-glasses', 0.9],
      ],
      sidequest: [
        ['win-scarlett', 0.95],
        ['win-mic', 0.85],
      ],
      pioneer: [
        ['win-briefcase', 0.85],
        ['win-briefcase', 0.7],
      ],
    };
    const spots: [string, number, number, number][] = [
      ['nu-n', rnd(150, 270), rnd(170, 220), 1.15],
      ['nu-gown', rnd(690, 810), rnd(150, 210), 0.72],
      ['nu-diploma', rnd(680, 820), rnd(340, 400), 0.6],
    ];
    const extraSpots: [number, number][] = [
      [rnd(110, 230), rnd(350, 420)],
      [rnd(330, 380), rnd(110, 160)],
      [rnd(840, 900), rnd(250, 300)],
    ];
    (unique[life] ?? []).forEach(([k, sc], i) =>
      spots.push([k, extraSpots[i][0], extraSpots[i][1], sc]),
    );
    spots.forEach(([n, x, y, sc], i) => {
      const key = `ui:${n}`;
      const has = this.textures.exists(key);
      const delay = 700 + i * 260;
      const glow = this.add
        .circle(x, y, 60 * sc + 10, 0x9b6bff, 0.2)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(65)
        .setAlpha(0);
      const art = has
        ? this.add.image(x, -90, key).setDepth(66).setScale(sc).setAngle(rnd(-40, 40))
        : addTitle(this, x, -90, ['N', 'CAP', 'DIPLOMA'][i] ?? '*', 60 * sc, [
            '#d9c8ff',
            '#8a5cff',
            '#4e2a84',
          ])
            .setOrigin(0.5)
            .setDepth(66);
      items.push(glow, art);
      // Fall with a soft bounce, settle upright, then drift.
      this.tweens.add({
        targets: art,
        y,
        angle: rnd(-6, 6),
        delay,
        duration: rnd(1100, 1500),
        ease: 'Bounce.easeOut',
        onComplete: () => float(art),
      });
      this.tweens.add({
        targets: glow,
        alpha: 1,
        delay: delay + 900,
        duration: 700,
        onComplete: () => float(glow),
      });
    });

    // Per-life background touches (tweens/timers only, all cleaned up with the scene).
    if (life === 'sidequest') {
      // Audio waveform bars pulsing along the bottom.
      const bars = Array.from({ length: 28 }, (_, k) =>
        this.add
          .rectangle(160 + k * 23, 470, 12, 30, k % 2 ? 0x9b6bff : 0xff5fb0, 0.55)
          .setOrigin(0.5, 1)
          .setDepth(64.5)
          .setAlpha(0),
      );
      fx.push(...bars);
      bars.forEach((r, k) => {
        this.tweens.add({ targets: r, alpha: 0.6, delay: 900, duration: 600 });
        this.tweens.add({
          targets: r,
          scaleY: rnd(1.6, 3.6),
          duration: rnd(260, 520),
          delay: k * 30,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      });
    } else if (life === 'pioneer') {
      // Green 1s and 0s raining behind everything (matrix style, subtle).
      for (let k = 0; k < 34; k++) {
        const t = addText(
          this,
          rnd(10, GAME_WIDTH - 10),
          rnd(-500, -20),
          Math.random() < 0.5 ? '1' : '0',
          {
            fontSize: `${Math.round(rnd(12, 22))}px`,
            color: '#39ff88',
          },
        )
          .setDepth(64.5)
          .setAlpha(rnd(0.25, 0.6));
        fx.push(t);
        this.tweens.add({
          targets: t,
          y: GAME_HEIGHT + 30,
          duration: rnd(2600, 5200),
          delay: rnd(0, 2500),
          repeat: -1,
          onRepeat: () => t.setText(Math.random() < 0.5 ? '1' : '0'),
        });
      }
      // Papers fluttering out of the briefcases.
      const papers = this.time.addEvent({
        delay: 420,
        startAt: 0,
        loop: true,
        callback: () => {
          if (!this.textures.exists('ui:win-paper')) return;
          const src = spots[3 + Math.floor(Math.random() * 2)] ?? spots[0];
          const pp = this.add
            .image(src[1] + rnd(-20, 20), src[2] - 10, 'ui:win-paper')
            .setScale(0.32)
            .setDepth(65.5)
            .setAngle(rnd(-30, 30));
          this.tweens.add({
            targets: pp,
            x: pp.x + rnd(-90, 90),
            y: pp.y + rnd(120, 220),
            angle: pp.angle + rnd(-160, 160),
            alpha: 0,
            duration: rnd(1800, 2600),
            ease: 'Sine.easeIn',
            onComplete: () => pp.destroy(),
          });
        },
      });
      this.time.delayedCall(0, () => (papers.paused = true));
      this.time.delayedCall(2400, () => (papers.paused = false));
    }
    const cls = addText(this, cx, 96, 'NORTHWESTERN  ·  CLASS OF 2027', {
      fontSize: '20px',
      color: '#cbb8ff',
      stroke: '#' + NU.toString(16).padStart(6, '0'),
      strokeThickness: 5,
    })
      .setOrigin(0.5)
      .setDepth(66)
      .setAlpha(0);
    this.tweens.add({ targets: cls, alpha: 1, delay: 1500, duration: 700 });
    // Then the result panel comes in; the winner steps aside and keeps glowing.
    this.time.delayedCall(3000, () => {
      this.tweens.add({
        targets: pose,
        x: GAME_WIDTH - 130,
        scale: '*=0.7',
        duration: 700,
        ease: 'Sine.easeInOut',
      });
      // Items stay fully visible: the result is a compact strip in the lower third.
      this.showResultPanel();
    });
  }

  private showResultPanel(): void {
    const w = this.state.matchWinner;
    const winner = w === 0 || w === 1 ? this.state.fighters[w] : null;
    const look = winner ? lookFor(winner.characterId) : null;
    const cx = GAME_WIDTH / 2;

    // Big result title across the top (above the falling items); YOU LOSE in red.
    // The compact strip in the lower third keeps the win line and the prompt.
    const lost = !!winner && this.localSlot() !== null && w !== this.localSlot();
    const title = addTitle(
      this,
      cx,
      44,
      !winner
        ? 'DRAW'
        : this.localSlot() !== null
          ? lost
            ? 'YOU LOSE'
            : 'YOU WIN'
          : `${look!.name} WINS`,
      64,
      lost ? GRADIENTS.red : GRADIENTS.gold,
      {},
    )
      .setOrigin(0.5)
      .setDepth(71);
    title.setScale(Math.min(1, (GAME_WIDTH - 40) / title.width));
    const py = 478;
    // No box: the lines float as plain text with a dark outline so the items stay visible.
    const ink = {
      stroke: '#07040f',
      strokeThickness: 5,
      shadow: { offsetX: 0, offsetY: 2, color: '#000000', blur: 4, fill: true, stroke: true },
    };
    const vsCpu = (this.cfg.mode ?? 'vsCpu') === 'vsCpu';
    const sub = addText(
      this,
      cx,
      py - 24,
      winner && vsCpu && w !== 0 ? 'The CPU picked this life for you.' : '',
      { fontSize: '13px', color: '#e8e0ff', ...ink },
    )
      .setOrigin(0.5)
      .setDepth(71);
    const line = addText(
      this,
      cx,
      sub.text ? py - 5 : py - 10,
      `"${look ? look.winLine : DRAW_LINE}"`,
      {
        fontSize: '17px',
        fontStyle: 'italic',
        color: '#ffffff',
        wordWrap: { width: 520 },
        align: 'center',
        ...ink,
      },
    )
      .setOrigin(0.5)
      .setDepth(71);
    // Beat the CPU in a real match: your life's ending plays (data/endings.json).
    const ending = vsCpu && w === 0 && !this.cfg.dev && !this.cfg.quickWait;
    const prompt = addText(
      this,
      cx,
      py + 20,
      ending
        ? 'ENTER: SEE YOUR ENDING     ESC: MENU'
        : this.cfg.mode === 'online'
          ? 'ENTER: BACK TO LOBBY     ESC: MENU'
          : 'ENTER: REMATCH     ESC: MENU',
      {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffd23f',
        ...ink,
      },
    )
      .setOrigin(0.5)
      .setDepth(71);
    for (const o of [title, sub, line, prompt]) {
      o.setAlpha(0);
      this.tweens.add({ targets: o, alpha: 1, duration: 400 });
    }
    this.tweens.add({
      targets: prompt,
      alpha: 0.3,
      duration: 500,
      yoyo: true,
      repeat: -1,
      delay: 400,
    });

    this.input.keyboard?.once('keydown-ENTER', () => {
      if (this.cfg.quickWait) {
        fadeTo(this, 'Online');
      } else if (this.cfg.mode === 'online') {
        online.backToLobby();
        fadeTo(this, 'Online');
      } else if (ending) {
        this.cameras.main.fadeOut(500, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () =>
          this.scene.start('Ending', { player: this.cfg.player }),
        );
      } else this.scene.restart(this.cfg);
    });
  }
}
