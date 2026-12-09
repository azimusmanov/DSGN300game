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

/** Background music per stage: assets/music/<name>.m4a (one is picked per match). */
/**
 * Music slot per stage: put album instrumentals in assets/music/<name>.m4a (gitignored) and
 * list them here; one is picked per match. Current entries are placeholders until the album
 * instrumentals arrive.
 */
export const STAGE_MUSIC: Record<string, string[]> = {
  show: ['xo-tour'], // Luv Is Rage (Uzi) — placeholder: XO Tour Llif3
  odyssey: ['hear-me-out'], // Lucy Bedroque — placeholder
  office: ['double-see'], // I AM MUSIC (Carti) — placeholder
  stoop: ['twenty-min'], // The Marshall Mathers LP — placeholder
  deathrace: ['mclaren-drive'], // Death Race for Love (Juice WRLD) — placeholder
  suburb: ['gave-her-everything'],
  subway: ['werewolf'],
  backyard: ['mclaren-drive'],
};
export const TITLE_MUSIC = 'music/gave-her-everything';
export const MENU_MUSIC = 'audio/menu';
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
] as const;
export const VOICE = ['fight', 'ko', 'round1', 'round2', 'round3', 'time'] as const;
export type SfxName = (typeof SFX)[number];
export type VoiceName = (typeof VOICE)[number];

const MUTE_KEY = 'threeLives.muted';

/** "music/xo-tour" → { key, path } if the file exists (m4a first, then mp3). */
function resolve(name: string): { key: string; path: string } | null {
  for (const ext of ['m4a', 'mp3']) {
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
  for (const n of VOICE) {
    const r = resolve(`audio/vo-${n}`);
    if (r && !scene.cache.audio.exists(r.key)) scene.load.audio(r.key, r.path);
  }
}

type Channel = 'music' | 'ambience';

class AudioDirector {
  private current: Record<Channel, { name: string; sound: Phaser.Sound.BaseSound } | null> = {
    music: null,
    ambience: null,
  };
  private ducked = false;
  private wanted: Record<Channel, string | null> = { music: null, ambience: null };

  /** Restore the saved mute setting and listen for M (call once from Boot). */
  private initialized = false;

  init(game: Phaser.Game): void {
    if (this.initialized) return;
    this.initialized = true;
    game.sound.mute = localStorage.getItem(MUTE_KEY) === '1';
    window.addEventListener('keydown', (e) => {
      if (e.key === 'm' || e.key === 'M') this.toggleMute(game);
    });
    // Browsers pause audio when the tab is hidden; Phaser resumes it.
    game.sound.pauseOnBlur = true;
  }

  toggleMute(game: Phaser.Game): void {
    game.sound.mute = !game.sound.mute;
    localStorage.setItem(MUTE_KEY, game.sound.mute ? '1' : '0');
  }

  music(scene: Phaser.Scene, name: string | null): void {
    this.play(scene, 'music', name, VOLUME.music);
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
    if (this.ducked === on) return;
    this.ducked = on;
    const m = this.current.music?.sound as Phaser.Sound.WebAudioSound | undefined;
    if (m && 'volume' in m)
      scene.tweens.add({ targets: m, volume: VOLUME.music * (on ? 0.35 : 1), duration: 500 });
  }

  sfx(scene: Phaser.Scene, name: SfxName, volume = 1): void {
    const key = `audio:audio/sfx-${name}`;
    if (scene.cache.audio.exists(key))
      scene.sound.play(key, { volume: VOLUME.sfx * volume, detune: Phaser.Math.Between(-80, 80) });
  }

  voice(scene: Phaser.Scene, name: VoiceName): void {
    const key = `audio:audio/vo-${name}`;
    if (scene.cache.audio.exists(key)) scene.sound.play(key, { volume: VOLUME.voice });
  }

  private play(scene: Phaser.Scene, ch: Channel, name: string | null, volume: number): void {
    this.wanted[ch] = name;
    const cur = this.current[ch];
    if (cur && cur.name === name) return;
    // Fade out whatever is playing on this channel.
    if (cur) {
      this.current[ch] = null;
      const s = cur.sound as Phaser.Sound.WebAudioSound;
      const key = s.key;
      const game = scene.game;
      scene.tweens.add({
        targets: s,
        volume: 0,
        duration: 600,
        onComplete: () => {
          s.destroy();
          // A decoded 3-minute track is ~65 MB of PCM: drop it from memory once it's not
          // playing (the browser keeps the small compressed file cached for a quick reload).
          if (this.current.music?.sound.key !== key && this.current.ambience?.sound.key !== key)
            game.cache.audio.remove(key);
        },
      });
    }
    if (!name) return;
    const r = resolve(name);
    if (!r) return;
    const start = () => {
      if (this.wanted[ch] !== name || this.current[ch]?.name === name) return;
      const s = scene.sound.add(r.key, { loop: true, volume: 0 }) as Phaser.Sound.WebAudioSound;
      s.play();
      this.current[ch] = { name, sound: s };
      const target = ch === 'music' && this.ducked ? volume * 0.35 : volume;
      scene.tweens.add({ targets: s, volume: target, duration: 900 });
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
