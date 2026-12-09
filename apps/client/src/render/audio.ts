import Phaser from 'phaser';
import assetFiles from 'virtual:asset-index';

/**
 * Music, ambience, sound effects, and the announcer. Purely cosmetic: driven by scenes
 * and engine events, never read by the simulation.
 *
 * - Music: one looping track at a time, cross-faded. Each stage has its own track list
 *   (one is picked per match); title and menus get calmer tracks. Tracks load lazily, the
 *   first time they're needed, so they never slow down the boot.
 * - Ambience: a quiet loop under the music, per stage (waves at the beach house, crowd at
 *   the show...). Music ducks between rounds so the calm ambience comes through.
 * - SFX and announcer: tiny files, preloaded in Boot.
 * - M toggles mute anywhere (remembered in localStorage).
 * Any file that doesn't exist (e.g. music/ is gitignored) is simply skipped.
 */

const existing = new Set(assetFiles);

export const VOLUME = { music: 0.42, ambience: 0.22, sfx: 0.55, voice: 0.85 };

/**
 * Music per stage: assets/music/<name>.(wav|m4a|mp3), gitignored (commercial tracks).
 * One is picked per match and loops forever.
 */
export const STAGE_MUSIC: Record<string, string[]> = {
  // Album stages: seamless bar-aligned loops (4 calm bars + 16 bars of the beat), cut from
  // Azim's instrumentals. WAV on purpose: AAC/MP3 padding would put a gap at the loop point.
  show: ['show-loop'], // Lil Uzi Vert - 7AM
  odyssey: ['odyssey-loop'], // Lucy Bedroque - Married to My Jeweler
  office: ['office-loop'], // Playboi Carti - Different Day
  stoop: ['stoop-loop'], // Eminem - Bitch Please II
  deathrace: ['deathrace-loop'], // Juice WRLD - Make Believe
  eternalatake: ['eternalatake-loop'], // Lil Uzi Vert - Bust Me
  letgo: ['letgo-loop'], // Avril Lavigne - Sk8er Boi
  believers: ['believers-loop'], // Fall Out Boy - Yule Shoot Your Eye Out
  suburb: ['gave-her-everything'],
  subway: ['werewolf'],
  backyard: ['mclaren-drive'],
};
/**
 * Lobby music pool (title, menus, match end, endings): Azim's "I need u" plus his own new beats.
 * One is picked at random each time lobby music starts; it keeps playing across menu screens.
 * Fights only ever play their stage's own song.
 */
export const LOBBY_TRACKS = [
  'music/lobby',
  'music/azaz-osamason',
  'music/azaz-icansee',
  'music/azaz-hyperpop',
];
/** Lobby music (title, menus, after a match, endings): Azim's "I need u" instrumental, whole song looped. */
export const TITLE_MUSIC = 'music/lobby';
export const MENU_MUSIC = 'music/lobby';
export const STAGE_AMBIENCE: Record<string, string> = {
  suburb: 'audio/amb-suburb',
  backyard: 'audio/amb-beach',
  subway: 'audio/amb-subway',
  stoop: 'audio/amb-subway',
  deathrace: 'audio/amb-odyssey',
  show: 'audio/amb-show',
  office: 'audio/amb-office',
  odyssey: 'audio/amb-odyssey',
};

export const SFX = [
  'punch',
  'kick',
  'block',
  'throw',
  'boom',
  'guitar',
  'zap',
  'cash',
  'beep',
  'pickup',
  'grunt1',
  'grunt2',
  'grunt3',
  'wilhelm',
] as const;
/** Per-power-up activation sounds (assets/audio/pu-<id>.mp3) plus pu-spawn for a drop landing. */
export const POWERUP_SFX = [
  'claude',
  'dietcoke',
  'spotify',
  'maccheese',
  'matcha',
  'preworkout',
  'instagram',
  'phone',
  'spawn',
];
export const VOICE = ['fight', 'ko', 'round1', 'round2', 'round3', 'time'] as const;
export type SfxName = (typeof SFX)[number];
export type VoiceName = (typeof VOICE)[number];

const MUTE_KEY = 'threeLives.muted';

/** "music/xo-tour" → { key, path } if the file exists (m4a first, then mp3). */
function resolve(name: string): { key: string; path: string } | null {
  for (const ext of ['wav', 'm4a', 'mp3']) {
    const path = `assets/${name}.${ext}`;
    if (existing.has(path)) return { key: `audio:${name}`, path };
  }
  return null;
}

/** Queue the small sounds (SFX + announcer) for Boot to preload. */
export function queueAudioLoads(scene: Phaser.Scene): void {
  for (const n of SFX) {
    const r = resolve(`audio/sfx-${n}`);
    if (r && !scene.cache.audio.exists(r.key)) scene.load.audio(r.key, r.path);
  }
  for (const n of POWERUP_SFX) {
    const r = resolve(`audio/pu-${n}`);
    if (r && !scene.cache.audio.exists(r.key)) scene.load.audio(r.key, r.path);
  }
  for (const n of VOICE) {
    const r = resolve(`audio/vo-${n}`);
    if (r && !scene.cache.audio.exists(r.key)) scene.load.audio(r.key, r.path);
  }
}

type Channel = 'music' | 'ambience';
type Snd = Phaser.Sound.WebAudioSound;

/**
 * Volume ramp that doesn't belong to any scene (scene tweens die when the scene shuts
 * down, which used to leave old tracks playing). Plain timers on the window.
 */
function ramp(sound: Snd, to: number, ms: number, done?: () => void): void {
  const from = sound.volume;
  const t0 = performance.now();
  const tick = () => {
    if (!sound.manager) return; // destroyed
    const k = Math.min(1, (performance.now() - t0) / Math.max(1, ms));
    sound.setVolume(from + (to - from) * k);
    if (k < 1) window.setTimeout(tick, 30);
    else done?.();
  };
  tick();
}

class AudioDirector {
  private current: Record<Channel, { name: string; sound: Phaser.Sound.BaseSound } | null> = {
    music: null,
    ambience: null,
  };
  private ducked = false;
  private wanted: Record<Channel, string | null> = { music: null, ambience: null };
  /** Every looping sound this director started, so none can ever be left behind. */
  private loops = new Set<Snd>();
  private game?: Phaser.Game;

  /** Restore the saved mute setting and listen for M (call once from Boot). */
  private initialized = false;

  init(game: Phaser.Game): void {
    if (this.initialized) return;
    this.initialized = true;
    this.game = game;
    // Hidden tab: pause everything; back: resume (only one game page plays at a time).
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) game.sound.pauseAll();
      else game.sound.resumeAll();
    });
    // Page closing / reloading: stop all sound right away.
    window.addEventListener('pagehide', () => game.sound.stopAll());
    (window as unknown as Record<string, unknown>).__audioDebug = () => this.debug();
    game.sound.mute = localStorage.getItem(MUTE_KEY) === '1';
    window.addEventListener('keydown', (e) => {
      if (e.key === 'm' || e.key === 'M') this.toggleMute(game);
    });
    // Browsers pause audio when the tab is hidden; Phaser resumes it.
    game.sound.pauseOnBlur = true;
    // `?rec=1` (demo videos): record the game's own audio output in the page.
    if (['1', '2'].includes(new URLSearchParams(location.search).get('rec') ?? '')) {
      game.sound.pauseOnBlur = false; // keep playing while the recording browser is unfocused
      this.exposeRecorder(game);
    }
  }

  private exposeRecorder(game: Phaser.Game): void {
    const mgr = game.sound as Phaser.Sound.WebAudioSoundManager;
    if (!('context' in mgr)) return;
    let rec: MediaRecorder | null = null;
    const chunks: Blob[] = [];
    const w = window as unknown as Record<string, unknown>;
    w.__recStart = () => {
      void mgr.context.resume();
      const dest = mgr.context.createMediaStreamDestination();
      // Record silently: the game's sound goes only to the recorder, not the speakers.
      game.sound.mute = false;
      try {
        mgr.masterVolumeNode.disconnect(mgr.context.destination);
      } catch {
        /* already disconnected */
      }
      mgr.masterVolumeNode.connect(dest);
      // ?rec=2: record the game canvas too (video + audio in one perfectly synced file).
      const withVideo = new URLSearchParams(location.search).get('rec') === '2';
      const stream = withVideo
        ? new MediaStream([
            ...game.canvas.captureStream(30).getVideoTracks(),
            ...dest.stream.getAudioTracks(),
          ])
        : dest.stream;
      rec = new MediaRecorder(
        stream,
        withVideo
          ? { mimeType: 'video/webm;codecs=vp9,opus', videoBitsPerSecond: 4_000_000 }
          : { mimeType: 'audio/webm;codecs=opus' },
      );
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onerror = (e) => console.error('[rec]', e);
      rec.start(1000);
      w.__recInfo = () => ({ state: rec?.state, chunks: chunks.length, ctx: mgr.context.state });
      return mgr.context.state;
    };
    w.__recStop = () =>
      new Promise<string>((resolve) => {
        if (!rec) return resolve('');
        rec.onstop = () => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result));
          fr.readAsDataURL(new Blob(chunks, { type: rec?.mimeType ?? 'audio/webm' }));
        };
        rec.stop();
      });
  }

  /** What's looping right now (dev check: there must be at most one music + one ambience). */
  debug(): { music: string | null; ambience: string | null; loops: string[] } {
    return {
      music: this.current.music?.name ?? null,
      ambience: this.current.ambience?.name ?? null,
      loops: [...this.loops].filter((x) => x.isPlaying).map((x) => x.key),
    };
  }

  /** Stop and free a looping sound (and its decoded audio if nothing else uses it). */
  private kill(sound: Snd): void {
    this.loops.delete(sound);
    const key = sound.key;
    const game = this.game;
    sound.stop();
    sound.destroy();
    const stillUsed = [...this.loops].some((x) => x.key === key);
    if (game && !stillUsed) game.cache.audio.remove(key);
  }

  /** Fade out and stop everything on both channels (match end, leaving the game). */
  stopAll(ms = 500): void {
    this.wanted = { music: null, ambience: null };
    for (const ch of ['music', 'ambience'] as const) {
      const cur = this.current[ch];
      this.current[ch] = null;
      if (cur) ramp(cur.sound as Snd, 0, ms, () => this.kill(cur.sound as Snd));
    }
  }

  toggleMute(game: Phaser.Game): void {
    game.sound.mute = !game.sound.mute;
    localStorage.setItem(MUTE_KEY, game.sound.mute ? '1' : '0');
  }

  music(scene: Phaser.Scene, name: string | null): void {
    this.play(scene, 'music', name, VOLUME.music);
  }

  /** Lobby music: keep the lobby track that's already on, otherwise pick one at random. */
  lobbyMusic(scene: Phaser.Scene): void {
    const on = this.wanted.music;
    if (on && LOBBY_TRACKS.includes(on)) return this.music(scene, on);
    const avail = LOBBY_TRACKS.filter((t) => resolve(t));
    const pool = avail.length ? avail : LOBBY_TRACKS;
    this.music(scene, pool[Math.floor(Math.random() * pool.length)]);
  }

  ambience(scene: Phaser.Scene, name: string | null): void {
    this.play(scene, 'ambience', name, VOLUME.ambience);
  }

  /** Pick one of a stage's tracks for this match. */
  stageTrack(stageId: string): string | null {
    const list = STAGE_MUSIC[stageId] ?? STAGE_MUSIC.backyard;
    const name = list[Math.floor(Math.random() * list.length)];
    return name ? `music/${name}` : null;
  }

  /** Between rounds: music drops so the calm ambience comes through. */
  duck(scene: Phaser.Scene, on: boolean): void {
    void scene;
    if (this.ducked === on) return;
    this.ducked = on;
    const m = this.current.music?.sound as Snd | undefined;
    if (m) ramp(m, VOLUME.music * (on ? 0.35 : 1), 500);
  }

  /**
   * Hit reactions: a grunt on some hits (not every one), and a rare Wilhelm-style scream,
   * more likely on a knockdown. Random pitch so it never sounds copy-pasted.
   */
  hitYell(scene: Phaser.Scene, heavy: boolean): void {
    const r = Math.random();
    if (r < (heavy ? 0.05 : 0.02)) this.sfx(scene, 'wilhelm', 0.9);
    else if (r < (heavy ? 0.55 : 0.3))
      this.sfx(
        scene,
        (['grunt1', 'grunt2', 'grunt3'] as const)[Math.floor(Math.random() * 3)],
        0.7,
      );
  }

  sfx(scene: Phaser.Scene, name: SfxName, volume = 1): void {
    const key = `audio:audio/sfx-${name}`;
    if (scene.cache.audio.exists(key))
      scene.sound.play(key, { volume: VOLUME.sfx * volume, detune: Phaser.Math.Between(-80, 80) });
  }

  /**
   * A power-up sound, with the music dipping for ~0.8 s so it can be heard.
   * Falls back to the generic pickup chime when an item has no sound of its own.
   */
  powerup(scene: Phaser.Scene, kind: string): void {
    const key = `audio:audio/pu-${kind}`;
    if (scene.cache.audio.exists(key)) scene.sound.play(key, { volume: VOLUME.sfx * 1.1 });
    else this.sfx(scene, 'pickup');
    this.dip(scene, 800);
  }

  /** A power-up dropping in: soft whoosh + landing thud, with a smaller music dip. */
  powerupDrop(scene: Phaser.Scene): void {
    const key = 'audio:audio/pu-spawn';
    if (scene.cache.audio.exists(key)) scene.sound.play(key, { volume: VOLUME.sfx * 0.8 });
    this.dip(scene, 500);
  }

  /** Briefly lower the music (power-up sounds), then bring it back. */
  dip(scene: Phaser.Scene, ms: number): void {
    void scene;
    const m = this.current.music?.sound as Snd | undefined;
    if (!m) return;
    const full = VOLUME.music * (this.ducked ? 0.35 : 1);
    ramp(m, full * 0.3, 90, () =>
      window.setTimeout(() => {
        if (this.current.music?.sound === m) ramp(m, full, 400);
      }, ms),
    );
  }

  voice(scene: Phaser.Scene, name: VoiceName): void {
    const key = `audio:audio/vo-${name}`;
    if (scene.cache.audio.exists(key)) scene.sound.play(key, { volume: VOLUME.voice });
  }

  private play(scene: Phaser.Scene, ch: Channel, name: string | null, volume: number): void {
    this.wanted[ch] = name;
    const cur = this.current[ch];
    if (cur && cur.name === name && (cur.sound as Snd).isPlaying) return;
    // Fade out whatever this channel was playing, then stop and free it.
    if (cur) {
      this.current[ch] = null;
      const old = cur.sound as Snd;
      ramp(old, 0, 500, () => this.kill(old));
    }
    if (!name) return;
    const r = resolve(name);
    if (!r) return;
    const start = () => {
      if (this.wanted[ch] !== name || this.current[ch]?.name === name) return;
      // Never stack: anything else still looping on this channel's key set goes now.
      for (const x of [...this.loops])
        if (
          x.key === r.key &&
          x !== this.current.music?.sound &&
          x !== this.current.ambience?.sound
        )
          this.kill(x);
      const snd = scene.sound.add(r.key, { loop: true, volume: 0 }) as Snd;
      this.loops.add(snd);
      snd.play();
      this.current[ch] = { name, sound: snd };
      ramp(snd, ch === 'music' && this.ducked ? volume * 0.35 : volume, 900);
    };
    if (scene.cache.audio.exists(r.key)) start();
    else {
      // Load just this track in the background; play when it's ready.
      scene.load.audio(r.key, r.path);
      scene.load.once(`filecomplete-audio-${r.key}`, start);
      scene.load.start();
    }
  }
}

export const audio = new AudioDirector();
