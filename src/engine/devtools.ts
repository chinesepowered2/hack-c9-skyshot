import type { FlickStatsSnapshot } from '../game/scoring';
import type { FlickTarget } from '../game/targets';
import type { LatencyStats } from './latency';
import type { FrameStats } from './loop';
import type { SceneId } from './scenes';

export interface SkyShotDebug {
  scene(): SceneId | null;
  seed(): number | null;
  fps(): number;
  frameStats(): FrameStats;
  version: string;
  drillPhase(): string | null;
  flickTarget(): FlickTarget | null;
  flickStats(): FlickStatsSnapshot | null;
  inputLatency(): LatencyStats | null;
}

declare global {
  interface Window {
    __skyshot?: SkyShotDebug;
  }
}

export function attachDebugTools(debug: SkyShotDebug): void {
  window.__skyshot = debug;
}
