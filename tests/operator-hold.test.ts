import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHoldController, HOLD_TO_OPEN_MS } from '../src/operator/hold';

describe('hold-to-open controller', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('completes after the full hold duration', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const hold = createHoldController({ onComplete });

    hold.start();
    expect(hold.isHolding()).toBe(true);
    vi.advanceTimersByTime(HOLD_TO_OPEN_MS - 1);
    expect(onComplete).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(hold.isHolding()).toBe(false);
  });

  it('cancels when released early', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const onCancel = vi.fn();
    const hold = createHoldController({ onComplete, onCancel });

    hold.start();
    vi.advanceTimersByTime(1500);
    hold.cancel();
    expect(onCancel).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(HOLD_TO_OPEN_MS);
    expect(onComplete).not.toHaveBeenCalled();
    expect(hold.isHolding()).toBe(false);
  });

  it('ignores repeated starts while holding', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const onStart = vi.fn();
    const hold = createHoldController({ onComplete, onStart });

    hold.start();
    vi.advanceTimersByTime(1000);
    hold.start();
    vi.advanceTimersByTime(1999);
    expect(onComplete).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('supports a custom duration', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const hold = createHoldController({ durationMs: 250, onComplete });

    hold.start();
    vi.advanceTimersByTime(250);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
