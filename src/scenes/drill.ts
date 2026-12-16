import type { AudioEngine } from '../engine/audio';
import type { Scene, SceneMachine } from '../engine/scenes';
import { createDrillStubScene } from './drill-stub';
import { createFlickScene } from './flick';
import type { FlickScene } from './flick';

export interface DrillSceneOptions {
  readonly audio?: AudioEngine;
}

export interface DrillSceneBundle {
  readonly scene: Scene;
  readonly flick: FlickScene;
}

export function createDrillScene(
  context: CanvasRenderingContext2D,
  options?: DrillSceneOptions,
): DrillSceneBundle {
  const flick = createFlickScene(context, options?.audio === undefined ? undefined : { audio: options.audio });
  const stub = createDrillStubScene(context);
  let active: Scene = flick;

  const scene: Scene = {
    id: 'drill',

    enter(machine: SceneMachine) {
      const run = machine.run();
      const index = run === null ? 0 : run.drillIndex;
      active = index === 0 ? flick : stub;
      active.enter(machine);
    },

    exit() {
      active.exit();
    },

    resize(width, height) {
      flick.resize?.(width, height);
      stub.resize?.(width, height);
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

  return { scene, flick };
}
