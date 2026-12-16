import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../src/engine/bus';

interface TestEvents {
  score: number;
  reset: undefined;
}

describe('EventBus', () => {
  it('delivers payloads to subscribers', () => {
    const bus = new EventBus<TestEvents>();
    const handler = vi.fn();
    bus.on('score', handler);

    bus.emit('score', 42);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(42);
  });

  it('stops delivery after unsubscribe', () => {
    const bus = new EventBus<TestEvents>();
    const handler = vi.fn();
    const off = bus.on('score', handler);

    bus.emit('score', 1);
    off();
    bus.emit('score', 2);

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('delivers to all subscribers and tolerates unsubscribe during emit', () => {
    const bus = new EventBus<TestEvents>();
    const calls: string[] = [];
    const offFirst = bus.on('score', (value) => {
      calls.push(`first:${value}`);
      offFirst();
    });
    bus.on('score', (value) => {
      calls.push(`second:${value}`);
    });

    bus.emit('score', 7);

    expect(calls).toEqual(['first:7', 'second:7']);
  });

  it('ignores events with no subscribers', () => {
    const bus = new EventBus<TestEvents>();
    expect(() => {
      bus.emit('reset', undefined);
    }).not.toThrow();
  });

  it('clears one event or all events', () => {
    const bus = new EventBus<TestEvents>();
    const scoreHandler = vi.fn();
    const resetHandler = vi.fn();
    bus.on('score', scoreHandler);
    bus.on('reset', resetHandler);

    bus.clear('score');
    bus.emit('score', 1);
    bus.emit('reset', undefined);

    expect(scoreHandler).not.toHaveBeenCalled();
    expect(resetHandler).toHaveBeenCalledTimes(1);

    bus.clear();
    bus.emit('reset', undefined);
    expect(resetHandler).toHaveBeenCalledTimes(1);
  });
});
