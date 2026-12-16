import type { PointerPoint } from './input';

export type SceneId = 'attract' | 'intro' | 'drill' | 'results' | 'initials';

export type DrillId = 'flick' | 'reaction' | 'track';

export const DRILL_ORDER: readonly DrillId[] = ['flick', 'reaction', 'track'];

export interface DrillStats {
  hits: number;
  misses: number;
  totalHitTimeMs: number;
  bestStreak: number;
}

export interface ReactionDrillStats extends DrillStats {
  reactionMs: number[];
  falseStarts: number;
}

export interface TrackDrillStats extends DrillStats {
  onTargetMs: number;
  totalHeldMs: number;
  coverage: number;
}

export interface DrillStatsByDrill {
  flick: DrillStats;
  reaction: ReactionDrillStats;
  track: TrackDrillStats;
}

export interface RunState {
  readonly seed: number;
  drillIndex: number;
  elapsedMs: number;
  score: number;
  drills: DrillStatsByDrill;
}

export function createDrillStats(): DrillStats {
  return {
    hits: 0,
    misses: 0,
    totalHitTimeMs: 0,
    bestStreak: 0,
  };
}

export function createDrillStatsByDrill(): DrillStatsByDrill {
  return {
    flick: createDrillStats(),
    reaction: {
      ...createDrillStats(),
      reactionMs: [],
      falseStarts: 0,
    },
    track: {
      ...createDrillStats(),
      onTargetMs: 0,
      totalHeldMs: 0,
      coverage: 0,
    },
  };
}

export function createRunState(seed: number): RunState {
  return {
    seed,
    drillIndex: 0,
    elapsedMs: 0,
    score: 0,
    drills: createDrillStatsByDrill(),
  };
}

export interface Scene {
  readonly id: SceneId;
  enter(machine: SceneMachine): void;
  exit(): void;
  resize?(width: number, height: number): void;
  update(dtSeconds: number): void;
  render(context: CanvasRenderingContext2D, alpha: number): void;
  pointerDown?(point: PointerPoint): void;
  pointerMove?(point: PointerPoint): void;
  pointerUp?(point: PointerPoint): void;
}

export interface SceneMachineOptions {
  readonly scenes: readonly Scene[];
  readonly seedProvider: () => number;
  readonly onTransition?: (from: SceneId | null, to: SceneId) => void;
}

export class SceneMachine {
  private readonly scenes = new Map<SceneId, Scene>();
  private readonly seedProvider: () => number;
  private readonly onTransition: ((from: SceneId | null, to: SceneId) => void) | undefined;
  private activeScene: Scene | null = null;
  private runState: RunState | null = null;
  private viewWidth = 0;
  private viewHeight = 0;

  constructor(options: SceneMachineOptions) {
    for (const scene of options.scenes) {
      this.scenes.set(scene.id, scene);
    }
    this.seedProvider = options.seedProvider;
    this.onTransition = options.onTransition;
  }

  current(): SceneId | null {
    return this.activeScene === null ? null : this.activeScene.id;
  }

  run(): RunState | null {
    return this.runState;
  }

  transition(next: SceneId): void {
    const nextScene = this.scenes.get(next);
    if (nextScene === undefined) {
      throw new Error(`Unknown scene: ${next}`);
    }
    const previous = this.activeScene === null ? null : this.activeScene.id;
    if (this.activeScene !== null) {
      this.activeScene.exit();
    }
    this.activeScene = null;
    if (next === 'attract') {
      this.runState = null;
    } else if (next === 'intro' && this.runState === null) {
      this.runState = createRunState(this.seedProvider());
    }
    this.activeScene = nextScene;
    nextScene.enter(this);
    if (this.viewWidth > 0 && this.viewHeight > 0) {
      nextScene.resize?.(this.viewWidth, this.viewHeight);
    }
    this.onTransition?.(previous, next);
  }

  resize(width: number, height: number): void {
    this.viewWidth = width;
    this.viewHeight = height;
    this.activeScene?.resize?.(width, height);
  }

  update(dtSeconds: number): void {
    this.activeScene?.update(dtSeconds);
  }

  render(context: CanvasRenderingContext2D, alpha: number): void {
    this.activeScene?.render(context, alpha);
  }

  pointerDown(point: PointerPoint): void {
    this.activeScene?.pointerDown?.(point);
  }

  pointerMove(point: PointerPoint): void {
    this.activeScene?.pointerMove?.(point);
  }

  pointerUp(point: PointerPoint): void {
    this.activeScene?.pointerUp?.(point);
  }
}
