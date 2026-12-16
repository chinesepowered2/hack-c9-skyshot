import type { AudioEngine } from '../engine/audio';
import type { Scene, SceneMachine } from '../engine/scenes';
import type { FlickScene } from './flick';
import { createFlickScene } from './flick';
import type { ReactionScene } from './reaction';
import { createReactionScene } from './reaction';
import type { TrackScene } from './track';
import { createTrackScene } from './track';

export interface DrillSceneOptions {
  readonly audio?: AudioEngine;
  readonly now?: () => number;
}

export interface DrillSceneBundle {
  readonly scene: Scene;
  readonly flick: FlickScene;
  readonly reaction: ReactionScene;
  readonly track: TrackScene;
}

interface SharedSceneOptions {
  readonly audio?: AudioEngine;
  readonly now?: () => number;
}

function sharedOptions(
  audio: AudioEngine | undefined,
  now: (() => number) | undefined,
): SharedSceneOptions | undefined {
  if (audio !== undefined && now !== undefined) {
    return { audio, now };
  }
  if (audio !== undefined) {
    return { audio };
  }
  if (now !== undefined) {
    return { now };
  }
  return undefined;
}

function resolveDrill(index: number): number {
  if (!Number.isFinite(index)) {
    return 0;
  }
  return Math.min(Math.max(0, Math.floor(index)), 2);
}

export function createDrillScene(
  context: CanvasRenderingContext2D,
  options?: DrillSceneOptions,
): DrillSceneBundle {
  const audio = options?.audio;
  const shared = sharedOptions(audio, options?.now);
  const flick = createFlickScene(context, shared);
  const reaction = createReactionScene(context, shared);
  const track = createTrackScene(context, audio === undefined ? undefined : { audio });
  let active: Scene = flick;

  const scene: Scene = {
    id: 'drill',

    enter(machine: SceneMachine) {
      const run = machine.run();
      const index = resolveDrill(run === null ? 0 : run.drillIndex);
      if (index === 1) {
        active = reaction;
      } else if (index === 2) {
        active = track;
      } else {
        active = flick;
      }
      active.enter(machine);
    },

    exit() {
      active.exit();
    },

    resize(width, height) {
      flick.resize?.(width, height);
      reaction.resize?.(width, height);
      track.resize?.(width, height);
    },

    update(dtSeconds) {
      active.update(dtSeconds);
    },

    render(ctx, alpha) {
      active.render(ctx, alpha);
    },

    pointerDown(point) {
      active.pointerDown?.(point);
    },

    pointerMove(point) {
      active.pointerMove?.(point);
    },

    pointerUp(point) {
      active.pointerUp?.(point);
    },
  };

  return { scene, flick, reaction, track };
}
