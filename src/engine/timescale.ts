export const NORMAL_TIME_SCALE = 1;
export const FAST_TIME_SCALE = 4;

/**
 * Debug time scale. ?fast=1 runs the simulation 4x faster, but only when the
 * build is a dev build (import.meta.env.DEV) or the URL also carries an explicit
 * seed parameter (a debug/e2e/soak run). Booth URLs never set either, so the
 * 60 s run stays real time in production.
 */
export function parseTimeScale(search: string, devBuild: boolean): number {
  const params = new URLSearchParams(search);
  if (params.get('fast') !== '1') {
    return NORMAL_TIME_SCALE;
  }
  const seeded = params.get('seed') !== null;
  if (!devBuild && !seeded) {
    return NORMAL_TIME_SCALE;
  }
  return FAST_TIME_SCALE;
}
