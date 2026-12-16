export interface CanvasRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface PointerPoint {
  readonly x: number;
  readonly y: number;
  readonly nx: number;
  readonly ny: number;
  readonly timeMs: number;
}

export interface PointerLike {
  readonly clientX: number;
  readonly clientY: number;
  readonly timeStamp: number;
  getCoalescedEvents?(): readonly PointerLike[];
}

export interface InputHandlers {
  pointerDown(point: PointerPoint): void;
  pointerMove(point: PointerPoint): void;
  pointerUp(point: PointerPoint): void;
}

export interface InputLayerOptions {
  readonly target: HTMLElement;
  readonly handlers: InputHandlers;
  readonly rect: () => CanvasRect;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function normalizePoint(
  clientX: number,
  clientY: number,
  rect: CanvasRect,
  timeMs: number,
): PointerPoint {
  const width = rect.width > 0 ? rect.width : 1;
  const height = rect.height > 0 ? rect.height : 1;
  const x = clamp(clientX - rect.left, 0, width);
  const y = clamp(clientY - rect.top, 0, height);
  return {
    x,
    y,
    nx: x / width,
    ny: y / height,
    timeMs,
  };
}

export function extractPoints(event: PointerLike, rect: CanvasRect): PointerPoint[] {
  const coalesced = event.getCoalescedEvents?.() ?? [];
  if (coalesced.length === 0) {
    return [normalizePoint(event.clientX, event.clientY, rect, event.timeStamp)];
  }
  const points: PointerPoint[] = [];
  for (const sample of coalesced) {
    points.push(normalizePoint(sample.clientX, sample.clientY, rect, sample.timeStamp));
  }
  return points;
}

export function attachInput(options: InputLayerOptions): () => void {
  const { target, handlers, rect } = options;

  const onPointerDown = (event: PointerEvent): void => {
    handlers.pointerDown(normalizePoint(event.clientX, event.clientY, rect(), event.timeStamp));
  };

  const onPointerMove = (event: PointerEvent): void => {
    const points = extractPoints(event, rect());
    for (const point of points) {
      handlers.pointerMove(point);
    }
  };

  const onPointerUp = (event: PointerEvent): void => {
    handlers.pointerUp(normalizePoint(event.clientX, event.clientY, rect(), event.timeStamp));
  };

  const onContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  target.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('contextmenu', onContextMenu);

  return () => {
    target.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('contextmenu', onContextMenu);
  };
}
