import type { PixelRect } from '../game/view';

export const SKY_WHITE = '#ffffff';
export const SKY_TEXT = '#e6f2ff';
export const SKY_ACCENT = '#7dd3fc';
export const SKY_DEEP = '#04122b';
export const SKY_MUTED = 'rgba(230, 242, 255, 0.78)';
export const SKY_PANEL = 'rgba(4, 18, 43, 0.62)';
export const SKY_PANEL_STROKE = 'rgba(125, 211, 252, 0.38)';

export type ButtonVariant = 'primary' | 'secondary' | 'disabled';

export function drawPanel(
  context: CanvasRenderingContext2D,
  rect: PixelRect,
  radius: number,
): void {
  context.save();
  context.beginPath();
  context.roundRect(rect.x, rect.y, rect.w, rect.h, radius);
  context.fillStyle = SKY_PANEL;
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = SKY_PANEL_STROKE;
  context.stroke();
  context.restore();
}

export function drawActionButton(
  context: CanvasRenderingContext2D,
  rect: PixelRect,
  label: string,
  variant: ButtonVariant,
  labelFont: string,
  radius: number,
): void {
  context.save();
  context.beginPath();
  context.roundRect(rect.x, rect.y, rect.w, rect.h, radius);
  if (variant === 'primary') {
    context.fillStyle = SKY_ACCENT;
    context.shadowColor = 'rgba(125, 211, 252, 0.75)';
    context.shadowBlur = rect.h * 0.35;
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = SKY_DEEP;
  } else if (variant === 'secondary') {
    context.fillStyle = 'rgba(4, 18, 43, 0.72)';
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = SKY_ACCENT;
    context.stroke();
    context.fillStyle = SKY_WHITE;
  } else {
    context.fillStyle = 'rgba(4, 18, 43, 0.55)';
    context.fill();
    context.fillStyle = 'rgba(230, 242, 255, 0.72)';
  }
  context.font = labelFont;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
  context.restore();
}
