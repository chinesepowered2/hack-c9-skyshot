export interface LatencyStats {
  readonly avgMs: number;
  readonly p95Ms: number;
}

const DEFAULT_CAPACITY = 120;

export class LatencyTracker {
  private readonly samples: Float32Array;
  private readonly scratch: Float32Array;
  private cursor = 0;
  private count = 0;

  constructor(capacity = DEFAULT_CAPACITY) {
    const size = Math.max(1, Math.floor(capacity));
    this.samples = new Float32Array(size);
    this.scratch = new Float32Array(size);
  }

  record(ms: number): void {
    const value = Number.isFinite(ms) ? Math.max(0, ms) : 0;
    this.samples[this.cursor] = value;
    this.cursor = (this.cursor + 1) % this.samples.length;
    if (this.count < this.samples.length) {
      this.count += 1;
    }
  }

  reset(): void {
    this.cursor = 0;
    this.count = 0;
    this.samples.fill(0);
    this.scratch.fill(0);
  }

  stats(): LatencyStats | null {
    if (this.count === 0) {
      return null;
    }
    let total = 0;
    for (let i = 0; i < this.count; i += 1) {
      const value = this.samples[i] ?? 0;
      this.scratch[i] = value;
      total += value;
    }
    const sorted = this.scratch.subarray(0, this.count);
    sorted.sort();
    const p95Index = Math.min(this.count - 1, Math.max(0, Math.ceil(this.count * 0.95) - 1));
    const p95 = sorted[p95Index] ?? 0;
    return {
      avgMs: Math.round((total / this.count) * 100) / 100,
      p95Ms: Math.round(p95 * 100) / 100,
    };
  }
}
