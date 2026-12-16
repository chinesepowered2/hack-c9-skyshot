import { describe, expect, it, vi } from 'vitest';
import { parseBoardMessage } from '../src/board/protocol';
import { createMemoryStore } from '../src/board/store';
import {
  createSettingsBus,
  DEFAULT_SETTINGS,
  loadSettings,
  metaPatchForSettings,
  persistSettings,
  settingsFromMeta,
} from '../src/operator/settings';

describe('operator settings bus', () => {
  it('starts from defaults and notifies subscribers on change', () => {
    const bus = createSettingsBus();
    expect(bus.get()).toEqual(DEFAULT_SETTINGS);
    const listener = vi.fn();
    const unsubscribe = bus.subscribe(listener);

    bus.set({ soundMuted: true });
    expect(bus.get()).toEqual({ soundMuted: true, reducedMotion: false });
    expect(listener).toHaveBeenCalledTimes(1);

    bus.set({ soundMuted: true });
    expect(listener).toHaveBeenCalledTimes(1);

    bus.set({ reducedMotion: true });
    expect(bus.get()).toEqual({ soundMuted: true, reducedMotion: true });
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    bus.set({ soundMuted: false });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('maps settings to and from meta fields', () => {
    expect(settingsFromMeta({ soundMuted: true, reducedMotion: false })).toEqual({
      soundMuted: true,
      reducedMotion: false,
    });
    expect(metaPatchForSettings({ soundMuted: true })).toEqual({ soundMuted: true });
    expect(metaPatchForSettings({ reducedMotion: false })).toEqual({ reducedMotion: false });
    expect(metaPatchForSettings({})).toEqual({});
  });

  it('persists settings in the board meta store', async () => {
    const store = createMemoryStore(true);
    expect(await loadSettings(store)).toEqual(DEFAULT_SETTINGS);

    await persistSettings(store, { soundMuted: true });
    await persistSettings(store, { reducedMotion: true });
    expect(await loadSettings(store)).toEqual({ soundMuted: true, reducedMotion: true });

    await persistSettings(store, { soundMuted: false });
    expect(await loadSettings(store)).toEqual({ soundMuted: false, reducedMotion: true });

    const meta = await store.getMeta();
    expect(meta.soundMuted).toBe(false);
    expect(meta.reducedMotion).toBe(true);
  });
});

describe('operator board messages', () => {
  it('parses event name and score refresh messages', () => {
    expect(parseBoardMessage({ type: 'event-name', name: 'Cloud9 Night' })).toEqual({
      type: 'event-name',
      name: 'Cloud9 Night',
    });
    expect(parseBoardMessage({ type: 'event-name', name: 42 })).toBeNull();
    expect(parseBoardMessage({ type: 'scores-changed' })).toEqual({ type: 'scores-changed' });
    expect(parseBoardMessage({ type: 'reset-today' })).toEqual({ type: 'reset-today' });
  });
});
