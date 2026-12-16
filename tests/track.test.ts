import { describe, expect, it } from 'vitest';
import { createRng } from '../src/engine/rng';
import {
  TRACK_MAX_POINTS,
  TRACK_SCORE_CURVE_POWER,
  trackCoverage,
  trackScore,
} from '../src/game/scoring';
import {
  createTrackAccumulator,
  isPointerOnTarget,
  resetTrackAccumulator,
  stepTrack,
} from '../src/game/track';
import {
  createTrackPath,
  TRACK_BASE_SPEED,
  TRACK_DURATION_MS,
  TRACK_MARGIN_BOTTOM,
  TRACK_MARGIN_TOP,
  TRACK_MARGIN_X,
  TRACK_MAX_SPEED,
  TRACK_SPEED_RAMP,
  TRACK_TARGET_RADIUS,
} from '../src/game/track-path';

const STEP_SECONDS = 1 / 120;

describe('track path', () => {
  it('stays inside the safe margins over 10k steps', () => {
    for (const seed of [1, 42, 987654321]) {
      const path = createTrackPath(createRng(seed));
      for (let i = 0; i < 10_000; i += 1) {
        const point = path.update(STEP_SECONDS, (i + 1) * STEP_SECONDS * 1000);
        expect(Number.isFinite(point.nx)).toBe(true);
        expect(Number.isFinite(point.ny)).toBe(true);
        expect(point.nx).toBeGreaterThanOrEqual(TRACK_MARGIN_X);
        expect(point.nx).toBeLessThanOrEqual(1 - TRACK_MARGIN_X);
        expect(point.ny).toBeGreaterThanOrEqual(TRACK_MARGIN_TOP);
        expect(point.ny).toBeLessThanOrEqual(1 - TRACK_MARGIN_BOTTOM);
      }
    }
  });

  it('never exceeds the speed limit or jumps velocity', () => {
    for (const seed of [3, 2026]) {
      const path = createTrackPath(createRng(seed));
      const start = path.current();
      let previous = { nx: start.nx, ny: start.ny };
      let previousVx = 0;
      let previousVy = 0;
      let maxSpeed = 0;
      let maxAccel = 0;
      for (let i = 0; i < 10_000; i += 1) {
        const elapsedMs = (i + 1) * STEP_SECONDS * 1000;
        const point = path.update(STEP_SECONDS, elapsedMs);
        const vx = (point.nx - previous.nx) / STEP_SECONDS;
        const vy = (point.ny - previous.ny) / STEP_SECONDS;
        const speed = Math.sqrt(vx * vx + vy * vy);
        if (speed > maxSpeed) {
          maxSpeed = speed;
        }
        if (i > 0) {
          const dvx = (vx - previousVx) / STEP_SECONDS;
          const dvy = (vy - previousVy) / STEP_SECONDS;
          const accel = Math.sqrt(dvx * dvx + dvy * dvy);
          if (accel > maxAccel) {
            maxAccel = accel;
          }
        }
        expect(speed).toBeLessThanOrEqual(TRACK_MAX_SPEED);
        previous = { nx: point.nx, ny: point.ny };
        previousVx = vx;
        previousVy = vy;
      }
      expect(maxSpeed).toBeGreaterThan(0.05);
      expect(maxAccel).toBeLessThan(10);
    }
  });

  it('is deterministic for the same seed and bounded by the speed ramp', () => {
    const pathA = createTrackPath(createRng(555));
    const pathB = createTrackPath(createRng(555));
    const pathC = createTrackPath(createRng(556));
    const pointsA: number[] = [];
    const pointsB: number[] = [];
    const pointsC: number[] = [];
    for (let i = 0; i < 500; i += 1) {
      const elapsedMs = (i + 1) * STEP_SECONDS * 1000;
      const a = pathA.update(STEP_SECONDS, elapsedMs);
      pointsA.push(a.nx, a.ny);
      const b = pathB.update(STEP_SECONDS, elapsedMs);
      pointsB.push(b.nx, b.ny);
      const c = pathC.update(STEP_SECONDS, elapsedMs);
      pointsC.push(c.nx, c.ny);
    }
    expect(pointsA).toEqual(pointsB);
    expect(pointsA).not.toEqual(pointsC);
    expect(TRACK_BASE_SPEED + TRACK_SPEED_RAMP).toBeLessThan(TRACK_MAX_SPEED);
    expect(TRACK_TARGET_RADIUS).toBeGreaterThan(0);
  });
});

describe('track accumulation', () => {
  it('accumulates on-target and held time per 120 Hz step', () => {
    const acc = createTrackAccumulator();
    const stepMs = STEP_SECONDS * 1000;
    const onTarget = stepTrack(acc, 100, 100, 20, 105, 100, true, true, stepMs);
    expect(onTarget).toBe(true);
    expect(acc.onTargetMs).toBeCloseTo(stepMs, 5);
    expect(acc.totalHeldMs).toBeCloseTo(stepMs, 5);

    const offTarget = stepTrack(acc, 100, 100, 20, 200, 100, true, true, stepMs);
    expect(offTarget).toBe(false);
    expect(acc.onTargetMs).toBeCloseTo(stepMs, 5);
    expect(acc.totalHeldMs).toBeCloseTo(stepMs * 2, 5);

    const notPressed = stepTrack(acc, 100, 100, 20, 105, 100, true, false, stepMs);
    expect(notPressed).toBe(false);
    expect(acc.onTargetMs).toBeCloseTo(stepMs, 5);
    expect(acc.totalHeldMs).toBeCloseTo(stepMs * 2, 5);

    const unknownPointer = stepTrack(acc, 100, 100, 20, 105, 100, false, true, stepMs);
    expect(unknownPointer).toBe(false);
    expect(acc.totalHeldMs).toBeCloseTo(stepMs * 3, 5);
    expect(acc.onTargetMs).toBeCloseTo(stepMs, 5);
  });

  it('resets cleanly and treats the radius boundary as on target', () => {
    const acc = createTrackAccumulator();
    expect(isPointerOnTarget(0, 0, 30, 40, 50)).toBe(true);
    expect(isPointerOnTarget(0, 0, 30, 40, 49.9)).toBe(false);
    stepTrack(acc, 100, 100, 20, 100, 100, true, true, 50);
    resetTrackAccumulator(acc);
    expect(acc.onTargetMs).toBe(0);
    expect(acc.totalHeldMs).toBe(0);
  });

  it('scores a full held run following the orb with full coverage', () => {
    const path = createTrackPath(createRng(2026));
    const acc = createTrackAccumulator();
    const width = 1920;
    const height = 1080;
    const minDim = Math.min(width, height);
    const radiusPx = TRACK_TARGET_RADIUS * minDim;
    const steps = Math.round((TRACK_DURATION_MS / 1000) / STEP_SECONDS);
    const stepMs = STEP_SECONDS * 1000;
    for (let i = 0; i < steps; i += 1) {
      const elapsedMs = (i + 1) * stepMs;
      const point = path.update(STEP_SECONDS, elapsedMs);
      stepTrack(acc, point.nx * width, point.ny * height, radiusPx, point.nx * width, point.ny * height, true, true, stepMs);
    }
    expect(acc.totalHeldMs).toBeCloseTo(TRACK_DURATION_MS, 0);
    expect(acc.onTargetMs).toBeCloseTo(TRACK_DURATION_MS, 0);
    expect(trackCoverage(acc.onTargetMs, acc.totalHeldMs)).toBeCloseTo(1, 5);
    expect(trackScore(acc.onTargetMs)).toBe(TRACK_MAX_POINTS);
  });
});

describe('track scoring', () => {
  it('scales superlinearly with coverage of the window and caps at the ceiling', () => {
    expect(TRACK_SCORE_CURVE_POWER).toBeGreaterThan(1);
    expect(trackScore(0)).toBe(0);
    expect(trackScore(100)).toBe(Math.round(TRACK_MAX_POINTS * 0.005 ** 2));
    expect(trackScore(1000)).toBe(6);
    expect(trackScore(10_000)).toBe(625);
    expect(trackScore(15_000)).toBe(1406);
    expect(trackScore(TRACK_DURATION_MS)).toBe(TRACK_MAX_POINTS);
    expect(trackScore(TRACK_DURATION_MS * 2)).toBe(TRACK_MAX_POINTS);
    expect(trackScore(19_950)).toBe(2488);
    expect(trackScore(-500)).toBe(0);
    expect(trackScore(Number.NaN)).toBe(0);
  });

  it('rewards doubling coverage by more than double the points', () => {
    const half = trackScore(TRACK_DURATION_MS / 2);
    const threeQuarters = trackScore((TRACK_DURATION_MS * 3) / 4);
    const quarter = trackScore(TRACK_DURATION_MS / 4);
    expect(trackScore(TRACK_DURATION_MS)).toBeGreaterThan(threeQuarters);
    expect(threeQuarters).toBeGreaterThan(half);
    expect(half).toBeGreaterThan(quarter);
    expect(half).toBeGreaterThan(quarter * 2);
    expect(threeQuarters).toBeGreaterThan(half * 2);
  });

  it('computes coverage safely', () => {
    expect(trackCoverage(500, 1000)).toBe(0.5);
    expect(trackCoverage(0, 0)).toBe(0);
    expect(trackCoverage(2000, 1000)).toBe(1);
    expect(trackCoverage(-10, 1000)).toBe(0);
  });
});
