import type { Scene, SceneMachine } from '../engine/scenes';
import { font } from './draw';
import { createSkyBackdrop } from './sky';

export const RESULTS_IDLE_SECONDS = 15;

export function createResultsStubScene(context: CanvasRenderingContext2D): Scene {
  const backdrop = createSkyBackdrop(context);
  let machineRef: SceneMachine | null = null;
  let elapsed = 0;
  let score = 0;
  let width = 0;
  let height = 0;
  let titleFont = '';
  let scoreFont = '';
  let labelFont = '';

  return {
    id: 'results',
    enter(machine) {
      machineRef = machine;
      elapsed = 0;
      const run = machine.run();
      score = run === null ? 0 : run.score;
    },
    exit() {
      machineRef = null;
      elapsed = 0;
    },
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      backdrop.resize(width, height);
      titleFont = font(800, height * 0.1);
      scoreFont = font(800, height * 0.16);
      labelFont = font(600, height * 0.035);
    },
    update(dtSeconds) {
      elapsed += dtSeconds;
      if (elapsed >= RESULTS_IDLE_SECONDS && machineRef !== null) {
        machineRef.transition('attract');
      }
    },
    render(ctx) {
      if (width <= 0 || height <= 0) {
        return;
      }
      backdrop.paint(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = titleFont;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(125, 211, 252, 0.8)';
      ctx.shadowBlur = height * 0.03;
      ctx.fillText('Run complete', width / 2, height * 0.32);
      ctx.shadowBlur = 0;
      ctx.font = scoreFont;
      ctx.fillStyle = '#e6f2ff';
      ctx.fillText(String(score), width / 2, height * 0.52);
      ctx.font = labelFont;
      ctx.fillStyle = 'rgba(230, 242, 255, 0.8)';
      ctx.fillText('Click to continue', width / 2, height * 0.74);
    },
    pointerDown() {
      if (machineRef !== null) {
        machineRef.transition('initials');
      }
    },
  };
}
