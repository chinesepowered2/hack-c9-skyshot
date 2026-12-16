export const DEFAULT_STEP_HZ = 120;
export const DEFAULT_MAX_FRAME_DELTA_MS = 100;
export const FRAME_BUFFER_SIZE = 600;

export interface FrameStats {
  readonly count: number;
  readonly avgMs: number;
  readonly p95Ms: number;
  readonly maxMs: number;
  readonly fps: number;
}

export interface LoopHooks {
  update(dtSeconds: number): void;
  render(alpha: number): void;
}

export interface LoopOptions {
  readonly hooks: LoopHooks;
  readonly stepHz?: number;
  readonly maxFrameDeltaMs?: number;
  readonly bufferSize?: number;
  readonly now?: () => number;
  readonly requestFrame?: (callback: () => void) => number;
  readonly cancelFrame?: (handle: number) => void;
}

export class GameLoop {
  private readonly hooks: LoopHooks;
  private readonly stepMs: number;
  private readonly stepSeconds: number;
  private readonly maxFrameDeltaMs: number;
  private readonly now: () => number;
  private readonly requestFrame: (callback: () => void) => number;
  private readonly cancelFrame: (handle: number) => void;
  private readonly workTimes: Float32Array;
  private readonly intervals: Float32Array;
  private readonly bufferSize: number;
  private frameCursor = 0;
  private recordedFrames = 0;
  private accumulatorMs = 0;
  private lastTimeMs = 0;
  private handle: number | null = null;
  private running = false;

  constructor(options: LoopOptions) {
    this.hooks = options.hooks;
    const stepHz = options.stepHz ?? DEFAULT_STEP_HZ;
    this.stepMs = 1000 / stepHz;
    this.stepSeconds = 1 / stepHz;
    this.maxFrameDeltaMs = options.maxFrameDeltaMs ?? DEFAULT_MAX_FRAME_DELTA_MS;
    this.now = options.now ?? (() => performance.now());
    this.requestFrame = options.requestFrame ?? ((callback) => requestAnimationFrame(callback));
    this.cancelFrame =
      options.cancelFrame ??
      ((handle) => {
        cancelAnimationFrame(handle);
      });
    this.bufferSize = options.bufferSize ?? FRAME_BUFFER_SIZE;
    this.workTimes = new Float32Array(this.bufferSize);
    this.intervals = new Float32Array(this.bufferSize);
  }

  isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.accumulatorMs = 0;
    this.lastTimeMs = this.now();
    this.handle = this.requestFrame(this.onFrame);
  }

  stop(): void {
    this.running = false;
    if (this.handle !== null) {
      this.cancelFrame(this.handle);
      this.handle = null;
    }
  }

  resetStats(): void {
    this.workTimes.fill(0);
    this.intervals.fill(0);
    this.frameCursor = 0;
    this.recordedFrames = 0;
  }

  frameStats(): FrameStats {
    const count = Math.min(this.recordedFrames, this.bufferSize);
    if (count === 0) {
      return { count: 0, avgMs: 0, p95Ms: 0, maxMs: 0, fps: 0 };
    }
    const work: number[] = [];
    let intervalSum = 0;
    for (let i = 0; i < count; i += 1) {
      const index = (this.frameCursor - 1 - i + this.bufferSize) % this.bufferSize;
      work.push(this.workTimes[index] ?? 0);
      intervalSum += this.intervals[index] ?? 0;
    }
    work.sort((a, b) => a - b);
    let workSum = 0;
    for (const value of work) {
      workSum += value;
    }
    const p95Index = Math.min(count - 1, Math.ceil(count * 0.95) - 1);
    const avgInterval = intervalSum / count;
    return {
      count,
      avgMs: workSum / count,
      p95Ms: work[p95Index] ?? 0,
      maxMs: work[count - 1] ?? 0,
      fps: avgInterval > 0 ? 1000 / avgInterval : 0,
    };
  }

  private readonly onFrame = (): void => {
    this.frame(this.now());
  };

  private frame(nowMs: number): void {
    if (!this.running) {
      return;
    }
    const rawDeltaMs = nowMs - this.lastTimeMs;
    this.lastTimeMs = nowMs;
    const deltaMs = Math.min(Math.max(rawDeltaMs, 0), this.maxFrameDeltaMs);
    this.recordInterval(deltaMs);

    const workStart = this.now();
    try {
      this.accumulatorMs += deltaMs;
      while (this.accumulatorMs >= this.stepMs) {
        this.hooks.update(this.stepSeconds);
        this.accumulatorMs -= this.stepMs;
      }
      this.hooks.render(this.accumulatorMs / this.stepMs);
    } catch (error) {
      this.accumulatorMs = 0;
      throw error;
    } finally {
      this.recordWork(Math.max(0, this.now() - workStart));
      this.handle = this.requestFrame(this.onFrame);
    }
  }

  private recordInterval(deltaMs: number): void {
    this.intervals[this.frameCursor] = deltaMs;
    this.workTimes[this.frameCursor] = 0;
    this.frameCursor = (this.frameCursor + 1) % this.bufferSize;
    this.recordedFrames += 1;
  }

  private recordWork(workMs: number): void {
    const index = (this.frameCursor - 1 + this.bufferSize) % this.bufferSize;
    this.workTimes[index] = workMs;
  }
}
