import { describe, expect, it } from 'vitest';
import { LatencyTracker } from '../src/engine/latency';

describe('LatencyTracker', () => {
  it('returns null until a sample is recorded', () => {
    const tracker = new LatencyTracker(8);
    expect(tracker.stats()).toBeNull();
  });

  it('computes average and p95 over recorded samples', () => {
    const tracker = new LatencyTracker(100);
    for (let i = 1; i <= 100; i += 1) {
      tracker.record(i);
    }
    const stats = tracker.stats();
    if (stats === null) {
      throw new Error('expected latency stats');
    }
    expect(stats.avgMs).toBeCloseTo(50.5, 2);
    expect(stats.p95Ms).toBe(95);
  });

  it('keeps only the newest samples when the buffer wraps', () => {
    const tracker = new LatencyTracker(4);
    tracker.record(1);
    tracker.record(2);
    tracker.record(3);
    tracker.record(4);
    tracker.record(5);
    tracker.record(6);
    const stats = tracker.stats();
    if (stats === null) {
      throw new Error('expected latency stats');
    }
    expect(stats.avgMs).toBeCloseTo(4.5, 2);
    expect(stats.p95Ms).toBe(6);
  });

  it('clamps negative and non-finite samples and resets cleanly', () => {
    const tracker = new LatencyTracker(4);
    tracker.record(-10);
    tracker.record(Number.NaN);
    const stats = tracker.stats();
    if (stats === null) {
      throw new Error('expected latency stats');
    }
    expect(stats.avgMs).toBe(0);
    expect(stats.p95Ms).toBe(0);
    tracker.reset();
    expect(tracker.stats()).toBeNull();
  });
});
