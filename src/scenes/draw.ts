const FONT_STACK = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

export function font(weight: number, sizePx: number): string {
  return `${weight} ${Math.round(sizePx)}px ${FONT_STACK}`;
}
