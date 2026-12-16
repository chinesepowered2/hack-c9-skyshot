import type { Scene, SceneMachine } from '../engine/scenes';
import { DRILL_ORDER } from '../engine/scenes';
import { drillInstruction } from '../game/run-flow';
import { font } from './draw';
import { createSkyBackdrop } from './sky';

export const INTRO_SECONDS = 3;
const TAU = Math.PI * 2;

export function createIntroScene(context: CanvasRenderingContext2D): Scene {
  const backdrop = createSkyBackdrop(context);
  let machineRef: SceneMachine | null = null;
  let elapsed = 0;
  let drillIndex = 0;
  let width = 0;
  let height = 0;
  let titleFont = '';
  let labelFont = '';
  let lineFont = '';
  let countdownFont = '';

  return {
    id: 'intro',
    enter(machine) {
      machineRef = machine;
      elapsed = 0;
      const run = machine.run();
      drillIndex = run === null ? 0 : Math.min(Math.max(0, run.drillIndex), DRILL_ORDER.length - 1);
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
      lineFont = font(600, height * 0.048);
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
      const instruction = drillInstruction(drillIndex);
      const progress = Math.min(1, elapsed / INTRO_SECONDS);
      const titleT = Math.min(1, elapsed / 0.45);
      const titleEase = 1 - (1 - titleT) * (1 - titleT);
      const lineT = Math.min(1, Math.max(0, (elapsed - 0.25) / 0.45));
      const lineEase = 1 - (1 - lineT) * (1 - lineT);
      const remaining = Math.max(0, Math.ceil(INTRO_SECONDS - elapsed));

      const centerX = width / 2;
      const ringX = centerX;
      const ringY = height * 0.44;
      const ringRadius = height * 0.19;
      ctx.save();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.22)';
      ctx.lineWidth = Math.max(4, height * 0.012);
      ctx.beginPath();
      ctx.arc(ringX, ringY, ringRadius, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = Math.max(4, height * 0.012);
      ctx.beginPath();
      ctx.arc(ringX, ringY, ringRadius, -Math.PI / 2, -Math.PI / 2 + TAU * progress);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = titleEase;
      ctx.font = labelFont;
      ctx.fillStyle = 'rgba(230, 242, 255, 0.85)';
      ctx.fillText(`Drill ${drillIndex + 1} of ${DRILL_ORDER.length}`, centerX, height * 0.16);
      ctx.font = titleFont;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(125, 211, 252, 0.8)';
      ctx.shadowBlur = height * 0.03;
      ctx.fillText(instruction.name, centerX, ringY + height * 0.02 + (1 - titleEase) * height * 0.05);
      ctx.shadowBlur = 0;

      ctx.globalAlpha = lineEase;
      ctx.font = lineFont;
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(instruction.line, centerX, height * 0.72);

      ctx.globalAlpha = 1;
      ctx.font = countdownFont;
      ctx.fillStyle = '#bae6fd';
      ctx.fillText(`Starting in ${remaining}`, centerX, height * 0.84);
      ctx.restore();
    },
  };
}
