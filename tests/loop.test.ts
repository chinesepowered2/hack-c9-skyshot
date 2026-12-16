import { describe, expect, it } from 'vitest';
import { GameLoop } from '../src/engine/loop';

interface FakeClock {
  readonly now: () => number;
  readonly requestFrame: (callback: () => void) => number;
  readonly cancelFrame: (handle: number) => void;
  setTime(ms: number): void;
  advance(ms: number): void;
  pump(): void;
  pending(): number;
}

function createFakeClock(): FakeClock {
  let time = 0;
  const queue: (() => void)[] = [];
  return {
    now: () => time,
    requestFrame: (callback) => {
      queue.push(callback);
      return queue.length;
    },
    cancelFrame: () => {
      queue.length = 0;
    },
    setTime: (ms) => {
      time = ms;
    },
    advance: (ms) => {
      time += ms;
    },
    pump: () => {
      const callback = queue.shift();
      if (callback === undefined) {
        throw new Error('No frame scheduled');
      }
      callback();
    },
    pending: () => queue.length,
  };
}

describe('GameLoop', () => {
  it('steps simulation at a fixed 120 Hz from frame delta', () => {
    const clock = createFakeClock();
    const updates: number[] = [];
    const alphas: number[] = [];
    const loop = new GameLoop({
      hooks: {
        update: (dtSeconds) => {
          updates.push(dtSeconds);
        },
        render: (alpha) => {
          alphas.push(alpha);
        },
      },
      now: clock.now,
      requestFrame: clock.requestFrame,
      cancelFrame: clock.cancelFrame,
    });

    loop.start();
    clock.setTime(20);
    clock.pump();

    expect(updates).toHaveLength(2);
    expect(updates[0]).toBeCloseTo(1 / 120, 10);
    expect(alphas).toHaveLength(1);
    expect(alphas[0]).toBeCloseTo(0.4, 6);

    clock.setTime(28);
    clock.pump();

    expect(updates).toHaveLength(3);
    expect(alphas[1]).toBeCloseTo(0.36, 6);
  });

  it('renders with interpolation alpha when no step is due', () => {
    const clock = createFakeClock();
    const updates: number[] = [];
    const alphas: number[] = [];
    const loop = new GameLoop({
      hooks: {
        update: (dtSeconds) => {
          updates.push(dtSeconds);
        },
        render: (alpha) => {
          alphas.push(alpha);
        },
      },
      now: clock.now,
      requestFrame: clock.requestFrame,
      cancelFrame: clock.cancelFrame,
    });

    loop.start();
    clock.setTime(5);
    clock.pump();

    expect(updates).toHaveLength(0);
    expect(alphas[0]).toBeCloseTo(0.6, 6);
  });

  it('clamps frame delta to 100 ms so a background tab never fast-forwards', () => {
    const clock = createFakeClock();
    const updates: number[] = [];
    const alphas: number[] = [];
    const loop = new GameLoop({
      hooks: {
        update: (dtSeconds) => {
          updates.push(dtSeconds);
        },
        render: (alpha) => {
          alphas.push(alpha);
        },
      },
      now: clock.now,
      requestFrame: clock.requestFrame,
      cancelFrame: clock.cancelFrame,
    });

    loop.start();
    clock.setTime(5000);
    clock.pump();

    expect(updates).toHaveLength(12);
    expect(alphas[0]).toBeCloseTo(0, 6);
  });

  it('keeps a ring buffer of the last 600 frames with work-time stats', () => {
    const clock = createFakeClock();
    const loop = new GameLoop({
      hooks: {
        update: () => {
          // no simulation work
        },
        render: () => {
          clock.advance(1);
        },
      },
      now: clock.now,
      requestFrame: clock.requestFrame,
      cancelFrame: clock.cancelFrame,
    });

    loop.start();
    for (let i = 1; i <= 650; i += 1) {
      clock.setTime(i * 16);
      clock.pump();
    }

    const stats = loop.frameStats();
    expect(stats.count).toBe(600);
    expect(stats.avgMs).toBeCloseTo(1, 3);
    expect(stats.p95Ms).toBeCloseTo(1, 3);
    expect(stats.maxMs).toBeCloseTo(1, 3);
    expect(stats.fps).toBeGreaterThan(60);
  });

  it('reports zeroed stats before the first frame', () => {
    const clock = createFakeClock();
    const loop = new GameLoop({
      hooks: {
        update: () => {
          // no simulation work
        },
        render: () => {
          // no drawing
        },
      },
      now: clock.now,
      requestFrame: clock.requestFrame,
      cancelFrame: clock.cancelFrame,
    });

    expect(loop.frameStats()).toEqual({ count: 0, avgMs: 0, p95Ms: 0, maxMs: 0, fps: 0 });
  });

  it('stops scheduling frames and restarts without a catch-up spike', () => {
    const clock = createFakeClock();
    const updates: number[] = [];
    const loop = new GameLoop({
      hooks: {
        update: (dtSeconds) => {
          updates.push(dtSeconds);
        },
        render: () => {
          // no drawing
        },
      },
      now: clock.now,
      requestFrame: clock.requestFrame,
      cancelFrame: clock.cancelFrame,
    });

    loop.start();
    clock.setTime(16);
    clock.pump();
    expect(updates).toHaveLength(1);
    expect(loop.isRunning()).toBe(true);

    loop.stop();
    expect(loop.isRunning()).toBe(false);
    expect(clock.pending()).toBe(0);

    clock.advance(5000);
    loop.start();
    expect(clock.pending()).toBe(1);

    clock.advance(16);
    clock.pump();
    expect(updates).toHaveLength(2);
  });

  it('keeps scheduling after a hook throws and clears the accumulator', () => {
    const clock = createFakeClock();
    const updates: number[] = [];
    let shouldThrow = true;
    const loop = new GameLoop({
      hooks: {
        update: (dtSeconds) => {
          updates.push(dtSeconds);
        },
        render: () => {
          if (shouldThrow) {
            throw new Error('render failed');
          }
        },
      },
      now: clock.now,
      requestFrame: clock.requestFrame,
      cancelFrame: clock.cancelFrame,
    });

    loop.start();
    clock.setTime(100);
    expect(() => {
      clock.pump();
    }).toThrow('render failed');
    expect(updates).toHaveLength(12);
    expect(clock.pending()).toBe(1);

    shouldThrow = false;
    clock.setTime(108);
    clock.pump();
    expect(updates).toHaveLength(12);
    expect(clock.pending()).toBe(1);
  });
});
