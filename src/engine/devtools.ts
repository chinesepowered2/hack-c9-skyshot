import type { ReactionTarget } from '../game/reaction';
import type {
  FlickStatsSnapshot,
  ReactionStatsSnapshot,
  TrackStatsSnapshot
} from '../game/scoring';
import type { FlickTarget } from '../game/targets';
import type { LatencyStats } from './latency';
import type { FrameStats } from './loop';
import type { SceneId } from './scenes';
import type { ReactionPhase } from '../scenes/reaction';
import type { TrackTargetView } from '../scenes/track';

export interface SkyShotDebug {
  scene(): SceneId | null;
  seed(): number | null;
  fps(): number;
  frameStats(): FrameStats;
  timeScale(): number;
  version: string;
  drillPhase(): string | null;
  flickTarget(): FlickTarget | null;
  flickStats(): FlickStatsSnapshot | null;
  reactionPhase(): ReactionPhase | null;
  reactionTarget(): ReactionTarget | null;
  reactionStats(): ReactionStatsSnapshot | null;
  trackTarget(): TrackTargetView | null;
  trackStats(): TrackStatsSnapshot | null;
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
