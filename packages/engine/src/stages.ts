import type { StageDef } from './types';
import odyssey from './data/stages/odyssey.json';
import backyard from './data/stages/backyard.json';
import show from './data/stages/show.json';
import office from './data/stages/office.json';
import suburb from './data/stages/suburb.json';
import subway from './data/stages/subway.json';

/**
 * Stage registry. Each stage is pure data (collision only); how it looks lives
 * in the client. Order here is the order on the stage-select screen.
 */
export const STAGE_IDS = ['suburb', 'backyard', 'show', 'office', 'subway', 'odyssey'] as const;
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
  backyard: toStage(backyard),
  show: toStage(show),
  office: toStage(office),
  suburb: toStage(suburb),
  subway: toStage(subway),
};

export const DEFAULT_STAGE_ID: StageId = 'odyssey';

export function isStageId(id: unknown): id is StageId {
  return typeof id === 'string' && (STAGE_IDS as readonly string[]).includes(id);
}

/** Never throws: unknown ids fall back to the default stage. */
export function getStage(id: string | null | undefined): StageDef {
  return isStageId(id) ? STAGES[id] : STAGES[DEFAULT_STAGE_ID];
}
