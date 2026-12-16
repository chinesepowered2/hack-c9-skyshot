import { createRng } from '../engine/rng';

export const TARGET_RADIUS_START = 0.045;
export const TARGET_RADIUS_FLOOR = 0.016;
export const TARGET_SHRINK_TAU_HITS = 16;
export const TARGET_EDGE_PAD = 0.035;
export const TARGET_HUD_TOP_FRACTION = 0.2;
export const TARGET_HUD_BOTTOM_FRACTION = 0.1;
export const SPAWN_NEAR_MIN = 0.1;
export const SPAWN_NEAR_MAX = 0.22;
export const SPAWN_FAR_MIN = 0.34;
export const SPAWN_FAR_MAX = 0.58;
const SPAWN_ATTEMPTS = 24;
const TAU = Math.PI * 2;

export interface FlickTarget {
  readonly nx: number;
  readonly ny: number;
  readonly r: number;
}

export interface TargetSpawner {
  next(hits: number, width: number, height: number): FlickTarget;
}

export function deriveDrillSeed(runSeed: number, drillIndex: number): number {
  let hash = (runSeed >>> 0) ^ Math.imul(drillIndex + 1, 0x9e3779b1);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

export function radiusForHits(hits: number): number {
  if (!Number.isFinite(hits) || hits <= 0) {
    return TARGET_RADIUS_START;
  }
  const decay = Math.exp(-hits / TARGET_SHRINK_TAU_HITS);
  const radius = TARGET_RADIUS_FLOOR + (TARGET_RADIUS_START - TARGET_RADIUS_FLOOR) * decay;
  return Math.min(TARGET_RADIUS_START, Math.max(TARGET_RADIUS_FLOOR, radius));
}

export function createTargetSpawner(seed: number): TargetSpawner {
  const rng = createRng(seed);
  let previous: FlickTarget | null = null;

  return {
    next(hits: number, width: number, height: number): FlickTarget {
      const r = radiusForHits(hits);
      if (width <= 0 || height <= 0) {
        const fallback: FlickTarget = { nx: 0.5, ny: 0.5, r };
        previous = fallback;
        return fallback;
      }
      const minDim = Math.min(width, height);
      const edge = (r + TARGET_EDGE_PAD) * minDim;
      const left = edge;
      const right = width - edge;
      const top = height * TARGET_HUD_TOP_FRACTION + edge;
      const bottom = height - height * TARGET_HUD_BOTTOM_FRACTION - edge;
      if (right <= left || bottom <= top) {
        const fallback: FlickTarget = { nx: 0.5, ny: 0.5, r };
        previous = fallback;
        return fallback;
      }

      let px = 0;
      let py = 0;
      let placed = false;
      if (previous !== null) {
        const prevX = previous.nx * width;
        const prevY = previous.ny * height;
        for (let attempt = 0; attempt < SPAWN_ATTEMPTS && !placed; attempt += 1) {
          const far = rng.next() < 0.5;
          const distance =
            (far ? rng.range(SPAWN_FAR_MIN, SPAWN_FAR_MAX) : rng.range(SPAWN_NEAR_MIN, SPAWN_NEAR_MAX)) *
            minDim;
          const angle = rng.range(0, TAU);
          const candidateX = prevX + Math.cos(angle) * distance;
          const candidateY = prevY + Math.sin(angle) * distance;
          if (candidateX >= left && candidateX <= right && candidateY >= top && candidateY <= bottom) {
            px = candidateX;
            py = candidateY;
            placed = true;
          }
        }
      }
      if (!placed) {
        px = rng.range(left, right);
        py = rng.range(top, bottom);
      }

      const target: FlickTarget = {
        nx: px / width,
        ny: py / height,
        r,
      };
      previous = target;
      return target;
    },
  };
}
