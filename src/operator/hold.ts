export const HOLD_TO_OPEN_MS = 3000;

export interface HoldOptions {
  readonly durationMs?: number;
  readonly onStart?: () => void;
  readonly onCancel?: () => void;
  readonly onComplete: () => void;
}

export interface HoldController {
  start(): void;
  cancel(): void;
  isHolding(): boolean;
}

export function createHoldController(options: HoldOptions): HoldController {
  const durationMs = Math.max(1, options.durationMs ?? HOLD_TO_OPEN_MS);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let holding = false;

  return {
    start() {
      if (holding) {
        return;
      }
      holding = true;
      options.onStart?.();
      timer = setTimeout(() => {
        timer = null;
        holding = false;
        options.onComplete();
      }, durationMs);
    },
    cancel() {
      if (!holding) {
        return;
      }
      holding = false;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      options.onCancel?.();
    },
    isHolding() {
      return holding;
    },
  };
}
