export interface HealthSnapshot {
  readonly sessionsPlayed: number;
  readonly fps: number | null;
  readonly frameP95Ms: number | null;
  readonly heapUsedBytes: number | null;
}

export function readUsedHeapBytes(): number | null {
  const candidate: unknown = 'memory' in performance ? performance.memory : null;
  if (typeof candidate !== 'object' || candidate === null || !('usedJSHeapSize' in candidate)) {
    return null;
  }
  const used = candidate.usedJSHeapSize;
  if (typeof used !== 'number' || !Number.isFinite(used)) {
    return null;
  }
  return used;
}

export function formatBytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export function formatFps(fps: number | null): string {
  return fps === null ? 'n/a' : String(Math.round(fps));
}

export function formatP95(ms: number | null): string {
  return ms === null ? 'n/a' : `${ms.toFixed(1)} ms`;
}
