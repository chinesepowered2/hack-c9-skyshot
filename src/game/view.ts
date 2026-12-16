export interface PixelRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface NormalizedRect {
  readonly nx: number;
  readonly ny: number;
  readonly nw: number;
  readonly nh: number;
}

export function makeRect(x: number, y: number, w: number, h: number): PixelRect {
  return { x, y, w, h };
}

export function containsPoint(rect: PixelRect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

export function normalizeRect(rect: PixelRect, width: number, height: number): NormalizedRect {
  const safeWidth = width > 0 ? width : 1;
  const safeHeight = height > 0 ? height : 1;
  return {
    nx: rect.x / safeWidth,
    ny: rect.y / safeHeight,
    nw: rect.w / safeWidth,
    nh: rect.h / safeHeight,
  };
}
