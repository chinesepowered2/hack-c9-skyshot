export interface IdleTimer {
  update(dtSeconds: number): void;
  reset(): void;
  elapsed(): number;
  expired(limitSeconds: number): boolean;
}

export function createIdleTimer(): IdleTimer {
  let elapsed = 0;

  return {
    update(dtSeconds) {
      if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
        return;
      }
      elapsed += dtSeconds;
    },
    reset() {
      elapsed = 0;
    },
    elapsed() {
      return elapsed;
    },
    expired(limitSeconds) {
      return Number.isFinite(limitSeconds) && limitSeconds > 0 && elapsed >= limitSeconds;
    },
  };
}
