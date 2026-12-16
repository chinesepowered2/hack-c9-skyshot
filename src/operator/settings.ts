import type { BoardMeta, BoardStore } from '../board/store';

export interface Settings {
  readonly soundMuted: boolean;
  readonly reducedMotion: boolean;
}

export interface SettingsPatch {
  readonly soundMuted?: boolean;
  readonly reducedMotion?: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  soundMuted: false,
  reducedMotion: false,
};

export type SettingsListener = (settings: Settings) => void;

export interface SettingsBus {
  get(): Settings;
  set(patch: SettingsPatch): void;
  subscribe(listener: SettingsListener): () => void;
}

export function settingsFromMeta(
  meta: Pick<BoardMeta, 'soundMuted' | 'reducedMotion'>,
): Settings {
  return {
    soundMuted: meta.soundMuted,
    reducedMotion: meta.reducedMotion,
  };
}

export function metaPatchForSettings(patch: SettingsPatch): Partial<BoardMeta> {
  let result: Partial<BoardMeta> = {};
  if (patch.soundMuted !== undefined) {
    result = { ...result, soundMuted: patch.soundMuted };
  }
  if (patch.reducedMotion !== undefined) {
    result = { ...result, reducedMotion: patch.reducedMotion };
  }
  return result;
}

export function createSettingsBus(initial: Settings = DEFAULT_SETTINGS): SettingsBus {
  let current: Settings = { ...initial };
  const listeners = new Set<SettingsListener>();

  return {
    get() {
      return current;
    },
    set(patch) {
      const next: Settings = {
        soundMuted: patch.soundMuted ?? current.soundMuted,
        reducedMotion: patch.reducedMotion ?? current.reducedMotion,
      };
      if (next.soundMuted === current.soundMuted && next.reducedMotion === current.reducedMotion) {
        return;
      }
      current = next;
      for (const listener of [...listeners]) {
        listener(current);
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export async function loadSettings(store: BoardStore): Promise<Settings> {
  const meta = await store.getMeta();
  return settingsFromMeta(meta);
}

export async function persistSettings(store: BoardStore, patch: SettingsPatch): Promise<void> {
  const metaPatch = metaPatchForSettings(patch);
  if (Object.keys(metaPatch).length === 0) {
    return;
  }
  await store.setMeta(metaPatch);
}
