import { describe, expect, it } from 'vitest';
import {
  TARGET_EDGE_PAD,
  TARGET_HUD_BOTTOM_FRACTION,
  TARGET_HUD_TOP_FRACTION,
  TARGET_RADIUS_FLOOR,
  TARGET_RADIUS_START,
  createTargetSpawner,
  deriveDrillSeed,
  radiusForHits,
} from '../src/game/targets';
import type { FlickTarget } from '../src/game/targets';

function sequence(seed: number, count: number, width: number, height: number): FlickTarget[] {
  const spawner = createTargetSpawner(seed);
  const targets: FlickTarget[] = [];
  for (let i = 0; i < count; i += 1) {
    targets.push(spawner.next(i, width, height));
  }
  return targets;
}

describe('flick target radius', () => {
  it('starts at the configured radius and shrinks smoothly toward the floor', () => {
    expect(radiusForHits(0)).toBe(TARGET_RADIUS_START);
    let previous = radiusForHits(0);
    for (let hits = 1; hits <= 80; hits += 1) {
      const radius = radiusForHits(hits);
      expect(radius).toBeLessThanOrEqual(previous);
      expect(radius).toBeGreaterThanOrEqual(TARGET_RADIUS_FLOOR);
      expect(radius).toBeLessThanOrEqual(TARGET_RADIUS_START);
      previous = radius;
    }
    expect(radiusForHits(1)).toBeLessThan(TARGET_RADIUS_START);
    expect(radiusForHits(1)).toBeGreaterThan(TARGET_RADIUS_FLOOR);
    expect(radiusForHits(100000)).toBeGreaterThanOrEqual(TARGET_RADIUS_FLOOR);
  });
});

describe('flick target spawner', () => {
  it('produces the same sequence for the same seed', () => {
    const first = sequence(4242, 40, 1280, 720);
    const second = sequence(4242, 40, 1280, 720);
    expect(second).toEqual(first);
  });

  it('produces a different sequence for a different seed', () => {
    const first = sequence(4242, 20, 1280, 720);
    const second = sequence(9001, 20, 1280, 720);
    expect(second).not.toEqual(first);
  });

  it('keeps targets inside the safe play area for any radius', () => {
    const sizes: readonly (readonly [number, number])[] = [
      [1280, 720],
      [1920, 1080],
      [800, 600],
    ];
    for (const size of sizes) {
      const width = size[0];
      const height = size[1];
      const minDim = Math.min(width, height);
      const targets = sequence(77, 60, width, height);
      for (let i = 0; i < targets.length; i += 1) {
        const target = targets[i];
        if (target === undefined) {
          throw new Error('missing target');
        }
        const radiusPx = target.r * minDim;
        const padPx = TARGET_EDGE_PAD * minDim;
        const x = target.nx * width;
        const y = target.ny * height;
        expect(target.r).toBe(radiusForHits(i));
        expect(x - radiusPx).toBeGreaterThanOrEqual(padPx - 1e-6);
        expect(x + radiusPx).toBeLessThanOrEqual(width - padPx + 1e-6);
        expect(y - radiusPx).toBeGreaterThanOrEqual(height * TARGET_HUD_TOP_FRACTION + padPx - 1e-6);
        expect(y + radiusPx).toBeLessThanOrEqual(
          height - height * TARGET_HUD_BOTTOM_FRACTION - padPx + 1e-6,
        );
      }
    }
  });

  it('mixes near and far spawn distances', () => {
    const width = 1280;
    const height = 720;
    const minDim = Math.min(width, height);
    const targets = sequence(31337, 80, width, height);
    let hasNear = false;
    let hasFar = false;
    for (let i = 1; i < targets.length; i += 1) {
      const previous = targets[i - 1];
      const current = targets[i];
      if (previous === undefined || current === undefined) {
        continue;
      }
      const dx = (current.nx - previous.nx) * width;
      const dy = (current.ny - previous.ny) * height;
      const distance = Math.hypot(dx, dy) / minDim;
      if (distance < 0.25) {
        hasNear = true;
      }
      if (distance > 0.3) {
        hasFar = true;
      }
    }
    expect(hasNear).toBe(true);
    expect(hasFar).toBe(true);
  });

  it('derives stable per-drill seeds', () => {
    expect(deriveDrillSeed(99, 0)).toBe(deriveDrillSeed(99, 0));
    expect(deriveDrillSeed(99, 0)).not.toBe(deriveDrillSeed(99, 1));
    expect(deriveDrillSeed(99, 0)).not.toBe(deriveDrillSeed(100, 0));
  });
});
