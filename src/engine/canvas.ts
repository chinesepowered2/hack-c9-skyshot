import type { CanvasRect } from './input';

export type ResizeListener = (width: number, height: number) => void;

export interface CanvasView {
  readonly context: CanvasRenderingContext2D;
  width(): number;
  height(): number;
  pixelRatio(): number;
  rect(): CanvasRect;
  onResize(listener: ResizeListener): () => void;
  dispose(): void;
}

export function createCanvasView(canvas: HTMLCanvasElement): CanvasView {
  const context = canvas.getContext('2d');
  if (context === null) {
    throw new Error('Canvas 2D context unavailable');
  }

  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let cachedRect: CanvasRect = { left: 0, top: 0, width: 0, height: 0 };
  const listeners = new Set<ResizeListener>();

  const applySize = (): void => {
    const box = canvas.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.round(box.width));
    const nextHeight = Math.max(1, Math.round(box.height));
    const nextRatio = Math.max(1, window.devicePixelRatio);
    cachedRect = {
      left: box.left,
      top: box.top,
      width: nextWidth,
      height: nextHeight,
    };
    if (nextWidth === width && nextHeight === height && nextRatio === pixelRatio) {
      return;
    }
    width = nextWidth;
    height = nextHeight;
    pixelRatio = nextRatio;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    for (const listener of listeners) {
      listener(width, height);
    }
  };

  const observer = new ResizeObserver(() => {
    applySize();
  });
  observer.observe(canvas);
  applySize();

  const onWindowResize = (): void => {
    applySize();
  };
  window.addEventListener('resize', onWindowResize);

  return {
    context,
    width: () => width,
    height: () => height,
    pixelRatio: () => pixelRatio,
    rect: () => cachedRect,
    onResize: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose: () => {
      observer.disconnect();
      window.removeEventListener('resize', onWindowResize);
      listeners.clear();
    },
  };
}
