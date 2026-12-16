import type { Scene, SceneMachine } from '../engine/scenes';
import { font } from './draw';
import { createSkyBackdrop } from './sky';

export const INITIALS_IDLE_SECONDS = 15;

export function createInitialsStubScene(context: CanvasRenderingContext2D): Scene {
  const backdrop = createSkyBackdrop(context);
  let machineRef: SceneMachine | null = null;
  let elapsed = 0;
  let width = 0;
  let height = 0;
  let titleFont = '';
  let labelFont = '';

  return {
    id: 'initials',
    enter(machine) {
      machineRef = machine;
      elapsed = 0;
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
    },
    update(dtSeconds) {
      elapsed += dtSeconds;
      if (elapsed >= INITIALS_IDLE_SECONDS && machineRef !== null) {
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
      ctx.fillText('Initials', width / 2, height * 0.38);
      ctx.shadowBlur = 0;
      ctx.font = labelFont;
      ctx.fillStyle = 'rgba(230, 242, 255, 0.8)';
      ctx.fillText('Initials picker coming soon', width / 2, height * 0.56);
      ctx.fillText('Click to finish', width / 2, height * 0.68);
    },
    pointerDown() {
      if (machineRef !== null) {
        machineRef.transition('attract');
      }
    },
  };
}
