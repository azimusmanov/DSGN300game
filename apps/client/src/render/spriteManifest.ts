import Phaser from 'phaser';
import { STAGE_IDS } from '@three-lives/engine';
import manifestJson from '../data/assets.json';
import { stageImageKey } from './stages/base';

/**
 * Reads data/assets.json and queues every sprite strip for loading.
 * Files that don't exist yet are simply skipped (rectangles are drawn instead).
 */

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

/** Portrait height in px (for laying out the title screen). */
export const PORTRAIT_HEIGHT = manifest.portraits?.height ?? 256;

export function queueSpriteLoads(scene: Phaser.Scene): void {
  const { frameWidth, frameHeight } = manifest;
  const portraitPath = manifest.portraits?.path ?? 'assets/portraits/';
  const stagePath = manifest.stages?.path ?? 'assets/stages/';
  for (const id of STAGE_IDS) {
    const key = stageImageKey(id);
    if (!scene.textures.exists(key)) scene.load.image(key, `${stagePath}${id}.png`);
  }
  for (const charId of Object.keys(manifest.characters ?? {})) {
    const key = portraitKey(charId);
    if (!scene.textures.exists(key)) scene.load.image(key, `${portraitPath}${charId}.png`);
  }
  for (const [charId, spec] of Object.entries(manifest.characters ?? {})) {
    for (const [anim, a] of Object.entries(spec.animations ?? {})) {
      const key = spriteKey(charId, anim);
      if (scene.textures.exists(key)) continue;
      scene.load.spritesheet(key, `${spec.basePath}${a.file ?? `${anim}.png`}`, {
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
    if (!key.startsWith('sprite:') && !key.startsWith('portrait:')) continue;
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
