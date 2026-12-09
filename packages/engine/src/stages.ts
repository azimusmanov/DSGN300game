import type { StageDef } from './types';
import odyssey from './data/stages/odyssey.json';
import show from './data/stages/show.json';
import office from './data/stages/office.json';
import suburb from './data/stages/suburb.json';
import subway from './data/stages/subway.json';
import stoop from './data/stages/stoop.json';
import deathrace from './data/stages/deathrace.json';
import eternalatake from './data/stages/eternalatake.json';
import letgo from './data/stages/letgo.json';
import believers from './data/stages/believers.json';

/**
 * Stage registry. Each stage is pure data (collision only); how it looks lives
 * in the client. Order here is the order on the stage-select screen.
 */
/** Album-cover stages first (show, odyssey, office, stoop, deathrace), then the originals. */
export const STAGE_IDS = [
  'show',
  'odyssey',
  'office',
  'stoop',
  'deathrace',
  'eternalatake',
  'letgo',
  'believers',
  'suburb',
  'subway',
] as const;
export type StageId = (typeof STAGE_IDS)[number];

interface RawStage {
  id: string;
  name: string;
  width: number;
  height: number;
  groundY: number;
  spawnX: number[];
  platforms: { x: number; y: number; w: number }[];
}

function toStage(raw: RawStage): StageDef {
  return Object.freeze({
    id: raw.id,
    name: raw.name,
    width: raw.width,
    height: raw.height,
    groundY: raw.groundY,
    spawnX: [raw.spawnX[0] ?? 240, raw.spawnX[1] ?? 720] as [number, number],
    platforms: raw.platforms.map((p) => ({ x: p.x, y: p.y, w: p.w })),
  });
}

const STAGES: Record<StageId, StageDef> = {
  odyssey: toStage(odyssey),
  show: toStage(show),
  office: toStage(office),
  suburb: toStage(suburb),
  subway: toStage(subway),
  stoop: toStage(stoop),
  deathrace: toStage(deathrace),
  eternalatake: toStage(eternalatake),
  letgo: toStage(letgo),
  believers: toStage(believers),
};

export const DEFAULT_STAGE_ID: StageId = 'odyssey';

export function isStageId(id: unknown): id is StageId {
  return typeof id === 'string' && (STAGE_IDS as readonly string[]).includes(id);
}

/** Never throws: unknown ids fall back to the default stage. */
export function getStage(id: string | null | undefined): StageDef {
  return isStageId(id) ? STAGES[id] : STAGES[DEFAULT_STAGE_ID];
}
