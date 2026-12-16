import type { Rng } from '../engine/rng';

export const TRACK_DURATION_MS = 20_000;
export const TRACK_MARGIN_X = 0.12;
export const TRACK_MARGIN_TOP = 0.2;
export const TRACK_MARGIN_BOTTOM = 0.18;
export const TRACK_WOBBLE_PAD = 0.02;
export const TRACK_TARGET_RADIUS = 0.06;

export const TRACK_WAYPOINT_MIN_DIST = 0.18;
export const TRACK_WAYPOINT_MAX_DIST = 0.36;
export const TRACK_WAYPOINT_ATTEMPTS = 32;
export const TRACK_MIN_SEGMENT_MS = 60;

export const TRACK_BASE_SPEED = 0.25;
export const TRACK_SPEED_RAMP = 0.08;
export const TRACK_MAX_SPEED = 0.6;

const TAU = Math.PI * 2;
const WOBBLE_AMP_X = 0.008;
const WOBBLE_AMP_Y = 0.008;
const WOBBLE_AMP_X2 = 0.006;
const WOBBLE_AMP_Y2 = 0.006;
const WOBBLE_AMP_X3 = 0.004;
const WOBBLE_AMP_Y3 = 0.004;
const WOBBLE_FREQ_X = 2.1;
const WOBBLE_FREQ_Y = 1.7;
const WOBBLE_FREQ_X2 = 3.7;
const WOBBLE_FREQ_Y2 = 2.9;
const WOBBLE_FREQ_X3 = 5.3;
const WOBBLE_FREQ_Y3 = 4.6;

const MIN_NX = TRACK_MARGIN_X + TRACK_WOBBLE_PAD;
const MAX_NX = 1 - TRACK_MARGIN_X - TRACK_WOBBLE_PAD;
const MIN_NY = TRACK_MARGIN_TOP + TRACK_WOBBLE_PAD;
const MAX_NY = 1 - TRACK_MARGIN_BOTTOM - TRACK_WOBBLE_PAD;

export interface TrackPoint {
  readonly nx: number;
  readonly ny: number;
}

export interface TrackPath {
  update(dtSeconds: number, elapsedMs: number): TrackPoint;
  current(): TrackPoint;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function smoothstep(u: number): number {
  const t = clamp(u, 0, 1);
  return t * t * (3 - 2 * t);
}

function speedAt(elapsedMs: number): number {
  const progress = clamp(elapsedMs / TRACK_DURATION_MS, 0, 1);
  return TRACK_BASE_SPEED + TRACK_SPEED_RAMP * progress;
}

export function createTrackPath(rng: Rng): TrackPath {
  const phaseX1 = rng.range(0, TAU);
  const phaseY1 = rng.range(0, TAU);
  const phaseX2 = rng.range(0, TAU);
  const phaseY2 = rng.range(0, TAU);
  const phaseX3 = rng.range(0, TAU);
  const phaseY3 = rng.range(0, TAU);

  const point: { nx: number; ny: number } = {
    nx: rng.range(MIN_NX, MAX_NX),
    ny: rng.range(MIN_NY, MAX_NY),
  };

  let startNx = point.nx;
  let startNy = point.ny;
  let endNx = point.nx;
  let endNy = point.ny;
  let segmentElapsedMs = 0;
  let segmentDurationMs = 1;

  const pickWaypoint = (fromNx: number, fromNy: number): { nx: number; ny: number } => {
    for (let attempt = 0; attempt < TRACK_WAYPOINT_ATTEMPTS; attempt += 1) {
      const angle = rng.range(0, TAU);
      const distance = rng.range(TRACK_WAYPOINT_MIN_DIST, TRACK_WAYPOINT_MAX_DIST);
      const candidateNx = fromNx + Math.cos(angle) * distance;
      const candidateNy = fromNy + Math.sin(angle) * distance;
      if (candidateNx >= MIN_NX && candidateNx <= MAX_NX && candidateNy >= MIN_NY && candidateNy <= MAX_NY) {
        return { nx: candidateNx, ny: candidateNy };
      }
    }
    const centerNx = (MIN_NX + MAX_NX) / 2;
    const centerNy = (MIN_NY + MAX_NY) / 2;
    return { nx: centerNx, ny: centerNy };
  };

  const beginSegment = (elapsedMs: number): void => {
    startNx = endNx;
    startNy = endNy;
    const waypoint = pickWaypoint(startNx, startNy);
    endNx = waypoint.nx;
    endNy = waypoint.ny;
    const dx = endNx - startNx;
    const dy = endNy - startNy;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const speed = speedAt(elapsedMs);
    segmentDurationMs = Math.max(TRACK_MIN_SEGMENT_MS, (distance / speed) * 1000);
    segmentElapsedMs = 0;
  };

  const wobbleXAt = (seconds: number): number =>
    WOBBLE_AMP_X * Math.sin(WOBBLE_FREQ_X * seconds + phaseX1) +
    WOBBLE_AMP_X2 * Math.sin(WOBBLE_FREQ_X2 * seconds + phaseX2) +
    WOBBLE_AMP_X3 * Math.sin(WOBBLE_FREQ_X3 * seconds + phaseX3);
  const wobbleYAt = (seconds: number): number =>
    WOBBLE_AMP_Y * Math.sin(WOBBLE_FREQ_Y * seconds + phaseY1) +
    WOBBLE_AMP_Y2 * Math.sin(WOBBLE_FREQ_Y2 * seconds + phaseY2) +
    WOBBLE_AMP_Y3 * Math.sin(WOBBLE_FREQ_Y3 * seconds + phaseY3);

  // Seed the first waypoint from the initial position.
  endNx = point.nx;
  endNy = point.ny;
  beginSegment(0);
  point.nx = startNx + wobbleXAt(0);
  point.ny = startNy + wobbleYAt(0);

  return {
    update(dtSeconds, elapsedMs) {
      const dtMs = Number.isFinite(dtSeconds) ? Math.max(0, dtSeconds * 1000) : 0;
      const safeElapsedMs = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
      segmentElapsedMs += dtMs;
      while (segmentElapsedMs >= segmentDurationMs) {
        const overflow = segmentElapsedMs - segmentDurationMs;
        beginSegment(safeElapsedMs);
        segmentElapsedMs = overflow;
      }
      const u = clamp(segmentElapsedMs / segmentDurationMs, 0, 1);
      const eased = smoothstep(u);
      const baseNx = startNx + (endNx - startNx) * eased;
      const baseNy = startNy + (endNy - startNy) * eased;
      const t = safeElapsedMs / 1000;
      point.nx = baseNx + wobbleXAt(t);
      point.ny = baseNy + wobbleYAt(t);
      return point;
    },
    current() {
      return point;
    },
  };
}
