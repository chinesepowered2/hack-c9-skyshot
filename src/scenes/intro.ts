import type { DrillId, Scene, SceneMachine } from '../engine/scenes';
import { DRILL_ORDER } from '../engine/scenes';
import { font } from './draw';
import { createSkyBackdrop } from './sky';

export const INTRO_SECONDS = 3;

const DRILL_NAMES: Record<DrillId, string> = {
  flick: 'Flick',
  reaction: 'Reaction',
  track: 'Track',
};

export function createIntroScene(context: CanvasRenderingContext2D): Scene {
  const backdrop = createSkyBackdrop(context);
  let machineRef: SceneMachine | null = null;
  let elapsed = 0;
  let drillIndex = 0;
  let width = 0;
  let height = 0;
  let titleFont = '';
  let labelFont = '';
  let countdownFont = '';

  return {
    id: 'intro',
    enter(machine) {
      machineRef = machine;
      elapsed = 0;
      const run = machine.run();
      drillIndex = run === null ? 0 : Math.min(run.drillIndex, DRILL_ORDER.length - 1);
    },
    exit() {
      machineRef = null;
      elapsed = 0;
    },
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      backdrop.resize(width, height);
      titleFont = font(800, height * 0.12);
      labelFont = font(600, height * 0.035);
      countdownFont = font(700, height * 0.05);
    },
    update(dtSeconds) {
      elapsed += dtSeconds;
      if (elapsed >= INTRO_SECONDS && machineRef !== null) {
        machineRef.transition('drill');
      }
    },
    render(ctx) {
      if (width <= 0 || height <= 0) {
        return;
      }
      backdrop.paint(ctx);
      const drill = DRILL_ORDER[drillIndex] ?? 'flick';
      const remaining = Math.max(0, Math.ceil(INTRO_SECONDS - elapsed));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = labelFont;
      ctx.fillStyle = 'rgba(230, 242, 255, 0.8)';
      ctx.fillText(`Drill ${drillIndex + 1} of ${DRILL_ORDER.length}`, width / 2, height * 0.3);
      ctx.font = titleFont;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(125, 211, 252, 0.8)';
      ctx.shadowBlur = height * 0.03;
      ctx.fillText(DRILL_NAMES[drill], width / 2, height * 0.45);
      ctx.shadowBlur = 0;
      ctx.font = countdownFont;
      ctx.fillStyle = '#e6f2ff';
      ctx.fillText(`Starting in ${remaining}`, width / 2, height * 0.64);
    },
  };
}
