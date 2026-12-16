import { formatSeed } from '../engine/seed';
import type { DrillId, Scene, SceneMachine } from '../engine/scenes';
import { DRILL_ORDER } from '../engine/scenes';
import { font } from './draw';
import { createSkyBackdrop } from './sky';

export const DRILL_SECONDS = 20;

const DRILL_NAMES: Record<DrillId, string> = {
  flick: 'Flick',
  reaction: 'Reaction',
  track: 'Track',
};

export function createDrillStubScene(context: CanvasRenderingContext2D): Scene {
  const backdrop = createSkyBackdrop(context);
  let machineRef: SceneMachine | null = null;
  let elapsed = 0;
  let drillIndex = 0;
  let seed = 0;
  let width = 0;
  let height = 0;
  let titleFont = '';
  let labelFont = '';
  let countdownFont = '';
  let footerFont = '';

  return {
    id: 'drill',
    enter(machine) {
      machineRef = machine;
      elapsed = 0;
      const run = machine.run();
      drillIndex = run === null ? 0 : Math.min(run.drillIndex, DRILL_ORDER.length - 1);
      seed = run === null ? 0 : run.seed;
    },
    exit() {
      machineRef = null;
      elapsed = 0;
    },
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      backdrop.resize(width, height);
      titleFont = font(800, height * 0.11);
      labelFont = font(600, height * 0.035);
      countdownFont = font(800, height * 0.22);
      footerFont = font(500, height * 0.024);
    },
    update(dtSeconds) {
      elapsed += dtSeconds;
      if (elapsed >= DRILL_SECONDS && machineRef !== null) {
        const run = machineRef.run();
        if (run !== null) {
          run.elapsedMs = Math.round(elapsed * 1000);
          run.drillIndex = Math.min(run.drillIndex + 1, DRILL_ORDER.length - 1);
        }
        machineRef.transition('results');
      }
    },
    render(ctx) {
      if (width <= 0 || height <= 0) {
        return;
      }
      backdrop.paint(ctx);
      const drill = DRILL_ORDER[drillIndex] ?? 'flick';
      const remaining = Math.max(0, Math.ceil(DRILL_SECONDS - elapsed));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = labelFont;
      ctx.fillStyle = 'rgba(230, 242, 255, 0.8)';
      ctx.fillText('Drill preview', width / 2, height * 0.22);
      ctx.font = titleFont;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(125, 211, 252, 0.8)';
      ctx.shadowBlur = height * 0.03;
      ctx.fillText(DRILL_NAMES[drill], width / 2, height * 0.36);
      ctx.shadowBlur = 0;
      ctx.font = countdownFont;
      ctx.fillStyle = '#e6f2ff';
      ctx.fillText(String(remaining), width / 2, height * 0.58);
      ctx.font = footerFont;
      ctx.fillStyle = '#0b2f66';
      ctx.fillText(formatSeed(seed), width / 2, height * 0.9);
    },
  };
}
