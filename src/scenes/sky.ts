export interface SkyBackdrop {
  resize(width: number, height: number): void;
  paint(context: CanvasRenderingContext2D): void;
}

export function createSkyBackdrop(context: CanvasRenderingContext2D): SkyBackdrop {
  let gradient: CanvasGradient | null = null;
  let width = 0;
  let height = 0;

  return {
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      if (width <= 0 || height <= 0) {
        gradient = null;
        return;
      }
      const next = context.createLinearGradient(0, 0, 0, height);
      next.addColorStop(0, '#04122b');
      next.addColorStop(0.45, '#0b2f66');
      next.addColorStop(0.8, '#2a6cb5');
      next.addColorStop(1, '#cfe6ff');
      gradient = next;
    },
    paint(target) {
      if (gradient === null) {
        return;
      }
      target.fillStyle = gradient;
      target.fillRect(0, 0, width, height);
    },
  };
}
