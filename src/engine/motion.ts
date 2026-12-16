let reducedMotionEnabled = false;

export function setReducedMotion(enabled: boolean): void {
  reducedMotionEnabled = enabled;
}

export function isReducedMotion(): boolean {
  return reducedMotionEnabled;
}
