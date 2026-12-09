import Phaser from 'phaser';
import { POWERUP_ITEMS, STAGE_IDS } from '@three-lives/engine';
import manifestJson from '../data/assets.json';
import assetFiles from 'virtual:asset-index';
import { stageImageKey } from './stages/base';

/**
 * Reads data/assets.json and queues every sprite strip for loading.
 * Files that don't exist yet are simply skipped (rectangles are drawn instead):
 * only paths in the build-time asset index are requested, so missing optional
 * art never shows up as a load error in the console.
 */

const existing = new Set(assetFiles);
const exists = (path: string) => existing.has(path);

export interface AnimSpec {
  fps: number;
  loop: boolean;
  file?: string;
}

interface CharacterSprites {
  basePath: string;
  scale: number;
  animations: Record<string, AnimSpec>;
}

interface Manifest {
  frameWidth: number;
  frameHeight: number;
  characters: Record<string, CharacterSprites>;
  portraits?: { width: number; height: number; path: string };
  stages?: { path: string };
}

const manifest = manifestJson as unknown as Manifest;

export const spriteKey = (characterId: string, anim: string) => `sprite:${characterId}:${anim}`;

export const portraitKey = (characterId: string) => `portrait:${characterId}`;

/** Special-move effect art in public/assets/fx/<name>.png (code-drawn shapes if missing). */
export const FX_NAMES = ['envelope', 'c4', 'explosion', 'bill', 'binary', 'wave'] as const;
export const fxKey = (name: string) => `fx:${name}`;

/** Portrait height in px (for laying out the title screen). */
export const PORTRAIT_HEIGHT = manifest.portraits?.height ?? 256;

export function queueSpriteLoads(scene: Phaser.Scene): void {
  const { frameWidth, frameHeight } = manifest;
  const portraitPath = manifest.portraits?.path ?? 'assets/portraits/';
  const stagePath = manifest.stages?.path ?? 'assets/stages/';
  for (const id of STAGE_IDS) {
    const key = stageImageKey(id);
    const path = `${stagePath}${id}.png`;
    if (!scene.textures.exists(key) && exists(path)) scene.load.image(key, path);
  }
  if (!scene.textures.exists(stageImageKey('menu')) && exists('assets/stages/menu.png'))
    scene.load.image(stageImageKey('menu'), 'assets/stages/menu.png');
  for (const n of [
    'nu-n',
    'nu-gown',
    'nu-diploma',
    'win-ring',
    'win-keys',
    'win-glasses',
    'win-scarlett',
    'win-mic',
    'win-briefcase',
    'win-paper',
  ]) {
    const path = `assets/ui/${n}.png`;
    if (!scene.textures.exists(`ui:${n}`) && exists(path)) scene.load.image(`ui:${n}`, path);
  }
  for (const id of STAGE_IDS) {
    const path = `assets/covers/${id}.jpg`;
    if (!scene.textures.exists(`cover:${id}`) && exists(path))
      scene.load.image(`cover:${id}`, path);
  }
  for (const kind of Object.keys(POWERUP_ITEMS)) {
    const path = `assets/pickups/${kind}.png`;
    const key = `pickup:${kind}`;
    if (!scene.textures.exists(key) && exists(path)) scene.load.image(key, path);
  }
  for (const name of FX_NAMES) {
    const path = `assets/fx/${name}.png`;
    if (!scene.textures.exists(fxKey(name)) && exists(path)) scene.load.image(fxKey(name), path);
  }
  for (const charId of Object.keys(manifest.characters ?? {})) {
    const key = portraitKey(charId);
    const path = `${portraitPath}${charId}.png`;
    if (!scene.textures.exists(key) && exists(path)) scene.load.image(key, path);
  }
  for (const [charId, spec] of Object.entries(manifest.characters ?? {})) {
    for (const [anim, a] of Object.entries(spec.animations ?? {})) {
      const key = spriteKey(charId, anim);
      const path = `${spec.basePath}${a.file ?? `${anim}.png`}`;
      if (scene.textures.exists(key) || !exists(path)) continue;
      scene.load.spritesheet(key, path, {
        frameWidth,
        frameHeight,
      });
    }
  }
}

/** Pixel art should stay crunchy when scaled: nearest-neighbor filtering. */
export function applyPixelFiltering(scene: Phaser.Scene): number {
  let loaded = 0;
  for (const key of scene.textures.getTextureKeys()) {
    if (
      !key.startsWith('sprite:') &&
      !key.startsWith('portrait:') &&
      !key.startsWith('fx:') &&
      !key.startsWith('pickup:')
    )
      continue;
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    loaded++;
  }
  return loaded;
}

export interface SpriteSet {
  scale: number;
  anims: Map<string, { key: string; frames: number; spec: AnimSpec }>;
}

/** The animations actually loaded for a character, or null if it has no idle sprite (use rectangles). */
export function spriteSetFor(scene: Phaser.Scene, characterId: string): SpriteSet | null {
  const spec = manifest.characters?.[characterId];
  if (!spec) return null;
  const anims = new Map<string, { key: string; frames: number; spec: AnimSpec }>();
  for (const [anim, a] of Object.entries(spec.animations ?? {})) {
    const key = spriteKey(characterId, anim);
    if (!scene.textures.exists(key)) continue;
    // frameTotal includes Phaser's internal __BASE frame.
    const frames = Math.max(1, scene.textures.get(key).frameTotal - 1);
    anims.set(anim, { key, frames, spec: a });
  }
  if (!anims.has('idle')) return null;
  return { scale: spec.scale ?? 1, anims };
}

/** Every animation name the manifest lists for a character (loaded or not). */
export function animNamesFor(characterId: string): string[] {
  return Object.keys(manifest.characters?.[characterId]?.animations ?? {});
}
