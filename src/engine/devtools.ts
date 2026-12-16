import type { FrameStats } from './loop';
import type { SceneId } from './scenes';

export interface SkyShotDebug {
  scene(): SceneId | null;
  seed(): number | null;
  fps(): number;
  frameStats(): FrameStats;
  version: string;
}

declare global {
  interface Window {
    __skyshot?: SkyShotDebug;
  }
}

export function attachDebugTools(debug: SkyShotDebug): void {
  window.__skyshot = debug;
}
