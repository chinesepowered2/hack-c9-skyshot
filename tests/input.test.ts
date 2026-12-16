import { describe, expect, it } from 'vitest';
import type { CanvasRect, PointerLike } from '../src/engine/input';
import { extractPoints, normalizePoint } from '../src/engine/input';

const rect: CanvasRect = { left: 100, top: 50, width: 800, height: 600 };

function pointer(clientX: number, clientY: number, timeStamp: number): PointerLike {
  return { clientX, clientY, timeStamp };
}

describe('normalizePoint', () => {
  it('maps client coordinates into canvas space and normalized space', () => {
    const point = normalizePoint(500, 350, rect, 12);
    expect(point.x).toBe(400);
    expect(point.y).toBe(300);
    expect(point.nx).toBeCloseTo(0.5, 10);
    expect(point.ny).toBeCloseTo(0.5, 10);
    expect(point.timeMs).toBe(12);
  });

  it('clamps points outside the canvas', () => {
    const before = normalizePoint(0, 0, rect, 0);
    expect(before.x).toBe(0);
    expect(before.y).toBe(0);
    expect(before.nx).toBe(0);
    expect(before.ny).toBe(0);

    const after = normalizePoint(5000, 5000, rect, 0);
    expect(after.x).toBe(800);
    expect(after.y).toBe(600);
    expect(after.nx).toBe(1);
    expect(after.ny).toBe(1);
  });

  it('handles zero-sized rects without dividing by zero', () => {
    const empty: CanvasRect = { left: 0, top: 0, width: 0, height: 0 };
    const point = normalizePoint(10, 10, empty, 0);
    expect(Number.isFinite(point.nx)).toBe(true);
    expect(Number.isFinite(point.ny)).toBe(true);
    expect(point.nx).toBe(1);
    expect(point.ny).toBe(1);
  });
});

describe('extractPoints', () => {
  it('falls back to the main event when there are no coalesced samples', () => {
    const points = extractPoints(pointer(300, 250, 5), rect);
    expect(points).toHaveLength(1);
    expect(points[0]?.x).toBe(200);
    expect(points[0]?.y).toBe(200);
    expect(points[0]?.timeMs).toBe(5);
  });

  it('returns every coalesced sample when available', () => {
    const event: PointerLike = {
      clientX: 300,
      clientY: 250,
      timeStamp: 9,
      getCoalescedEvents: () => [
        pointer(200, 150, 1),
        pointer(250, 200, 2),
        pointer(300, 250, 3),
      ],
    };
    const points = extractPoints(event, rect);
    expect(points).toHaveLength(3);
    expect(points.map((point) => point.timeMs)).toEqual([1, 2, 3]);
    expect(points[0]?.x).toBe(100);
    expect(points[0]?.y).toBe(100);
    expect(points[2]?.y).toBe(200);
  });

  it('uses the main event when the coalesced list is empty', () => {
    const event: PointerLike = {
      clientX: 300,
      clientY: 250,
      timeStamp: 9,
      getCoalescedEvents: () => [],
    };
    const points = extractPoints(event, rect);
    expect(points).toHaveLength(1);
    expect(points[0]?.timeMs).toBe(9);
    expect(points[0]?.x).toBe(200);
  });
});
