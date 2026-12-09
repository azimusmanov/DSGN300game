import Phaser from 'phaser';
import type { StageDef } from '@three-lives/engine';
import { getStage, STAGE_IDS } from '@three-lives/engine';
import { Backdrop, stageImageKey } from './base';
import { BackyardBackdrop } from './backyard';
import { OdysseyBackdrop } from './odyssey';
import { OfficeBackdrop } from './office';
import { ShowBackdrop } from './show';

export { addScreenOverlays, type Backdrop } from './base';

/** Presentation info for the stage-select screen. */
export interface StageLook {
  name: string;
  /** Whose life this stage belongs to (character id), if anyone's. */
  owner: string | null;
  blurb: string;
}

export const STAGE_LOOKS: Record<string, StageLook> = {
  backyard: { name: 'THE BEACH HOUSE', owner: 'standard', blurb: 'Sunny mansion on the beach' },
  show: { name: 'THE SHOW', owner: 'sidequest', blurb: 'Sold-out ballroom concert' },
  office: { name: 'THE OFFICE', owner: 'pioneer', blurb: 'High above Manhattan' },
  odyssey: { name: 'THE ODYSSEY', owner: null, blurb: 'Where all three lives meet' },
};

export function createBackdrop(scene: Phaser.Scene, stage: StageDef): Backdrop {
  switch (stage.id) {
    case 'backyard':
      return new BackyardBackdrop(scene, stage).build();
    case 'show':
      return new ShowBackdrop(scene, stage).build();
    case 'office':
      return new OfficeBackdrop(scene, stage).build();
    default:
      return new OdysseyBackdrop(scene, stage).build();
  }
}

export const stageThumbKey = (id: string) => `stage-thumb:${id}`;

/**
 * Small preview cards for stage select: a simple painting of each stage plus
 * its real platform layout (so you can see the structure at a glance).
 * A dropped-in stage PNG is used as the thumbnail when present.
 */
export function ensureStageThumbs(scene: Phaser.Scene, w: number, h: number): void {
  for (const id of STAGE_IDS) {
    const key = stageThumbKey(id);
    if (scene.textures.exists(key)) continue;
    const tex = scene.textures.createCanvas(key, w, h);
    const ctx = tex?.getContext();
    if (!tex || !ctx) continue;
    const stage = getStage(id);
    const sx = w / stage.width;
    const sy = h / stage.height;
    const img = scene.textures.exists(stageImageKey(id))
      ? (scene.textures.get(stageImageKey(id)).getSourceImage() as CanvasImageSource)
      : null;
    if (img) ctx.drawImage(img, 0, 0, w, h);
    else paintThumb(ctx, id, w, h, stage.groundY * sy);
    // Platforms from the real stage data
    for (const p of stage.platforms) {
      ctx.fillStyle = id === 'odyssey' ? '#ffd6ff' : id === 'show' ? '#c9a24a' : '#9b6b43';
      ctx.fillRect(p.x * sx, p.y * sy, p.w * sx, Math.max(2, 4 * sy));
    }
    tex.refresh();
  }
}

function paintThumb(ctx: CanvasRenderingContext2D, id: string, w: number, h: number, gy: number) {
  const grad = (stops: [number, string][], y0: number, y1: number) => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    for (const [o, c] of stops) g.addColorStop(o, c);
    return g;
  };
  switch (id) {
    case 'backyard': {
      ctx.fillStyle = grad(
        [
          [0, '#7f9fbd'],
          [1, '#dfe6e8'],
        ],
        0,
        h * 0.55,
      );
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#4f84a0';
      ctx.fillRect(0, h * 0.55, w, h * 0.12);
      ctx.fillStyle = '#e9dcb3';
      ctx.fillRect(0, h * 0.67, w, h * 0.04);
      ctx.fillStyle = '#8db873';
      ctx.fillRect(0, h * 0.71, w, gy - h * 0.71);
      ctx.fillStyle = '#e7dcc6';
      ctx.fillRect(w * 0.31, gy - h * 0.35, w * 0.38, h * 0.35);
      ctx.fillStyle = '#8a4e3c';
      ctx.beginPath();
      ctx.moveTo(w * 0.29, gy - h * 0.35);
      ctx.lineTo(w * 0.5, gy - h * 0.5);
      ctx.lineTo(w * 0.71, gy - h * 0.35);
      ctx.fill();
      ctx.fillStyle = '#7bb565';
      ctx.fillRect(0, gy, w, h - gy);
      break;
    }
    case 'show': {
      ctx.fillStyle = '#0c0716';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#2b1520';
      ctx.fillRect(0, h * 0.28, w * 0.31, gy - h * 0.28);
      ctx.fillRect(w * 0.69, h * 0.28, w * 0.31, gy - h * 0.28);
      ctx.fillStyle = '#9e1b2e';
      ctx.fillRect(w * 0.31, h * 0.22, w * 0.38, gy - h * 0.3);
      const beams = ['rgba(255,46,136,0.35)', 'rgba(46,196,214,0.35)', 'rgba(255,210,63,0.35)'];
      beams.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(w * (0.38 + i * 0.12), h * 0.2);
        ctx.lineTo(w * (0.28 + i * 0.16), gy);
        ctx.lineTo(w * (0.4 + i * 0.16), gy);
        ctx.fill();
      });
      ctx.fillStyle = '#1a1016';
      ctx.fillRect(0, gy, w, h - gy);
      break;
    }
    case 'office': {
      ctx.fillStyle = grad(
        [
          [0, '#5f7fae'],
          [0.6, '#b9a7c4'],
          [1, '#f2c49c'],
        ],
        h * 0.12,
        h * 0.74,
      );
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#5e6585';
      for (let i = 0; i < 12; i++) {
        const bh = h * (0.12 + ((i * 37) % 23) / 60);
        ctx.fillRect(i * (w / 12), h * 0.74 - bh, w / 12 - 1, bh);
      }
      ctx.fillStyle = '#e9e6e1';
      ctx.fillRect(0, 0, w, h * 0.12);
      ctx.fillStyle = '#2b2f38';
      for (let x = 0; x <= w; x += w / 8) ctx.fillRect(x - 1, h * 0.12, 2, h * 0.62);
      ctx.fillStyle = '#f1eee9';
      ctx.fillRect(0, h * 0.74, w, gy - h * 0.74);
      ctx.fillStyle = '#cfc7bc';
      ctx.fillRect(0, gy, w, h - gy);
      ctx.fillStyle = '#5e7f7a';
      ctx.fillRect(w * 0.25, gy + 2, w * 0.5, h - gy - 4);
      break;
    }
    default: {
      ctx.fillStyle = grad(
        [
          [0, '#05030f'],
          [0.55, '#1d0b3d'],
          [1, '#ff4f7b'],
        ],
        0,
        gy,
      );
      ctx.fillRect(0, 0, w, gy);
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(w / 2, gy - h * 0.12, h * 0.2, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#2a1050';
      ctx.fillRect(0, gy - h * 0.08, w, h * 0.08);
      ctx.fillStyle = '#1a0630';
      ctx.fillRect(0, gy, w, h - gy);
      ctx.strokeStyle = 'rgba(255,46,136,0.7)';
      for (let i = -6; i <= 6; i++) {
        ctx.beginPath();
        ctx.moveTo(w / 2 + i * 8, gy);
        ctx.lineTo(w / 2 + i * 30, h);
        ctx.stroke();
      }
    }
  }
}
