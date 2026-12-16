export interface TrackAccumulator {
  onTargetMs: number;
  totalHeldMs: number;
}

export function createTrackAccumulator(): TrackAccumulator {
  return {
    onTargetMs: 0,
    totalHeldMs: 0,
  };
}

export function resetTrackAccumulator(acc: TrackAccumulator): void {
  acc.onTargetMs = 0;
  acc.totalHeldMs = 0;
}

export function isPointerOnTarget(
  pointerX: number,
  pointerY: number,
  orbX: number,
  orbY: number,
  orbRadiusPx: number,
): boolean {
  const dx = pointerX - orbX;
  const dy = pointerY - orbY;
  return dx * dx + dy * dy <= orbRadiusPx * orbRadiusPx;
}

/**
 * Track scoring is evaluated once per fixed 120 Hz simulation step against the
 * latest pointer position (from pointerdown, pointerup or the newest coalesced
 * pointermove sample). Coalesced samples between steps update the latest
 * position instead of adding extra score ticks, so fast circles are scored by
 * the same 120 Hz clock as everything else and cannot be double counted.
 */
export function stepTrack(
  acc: TrackAccumulator,
  orbX: number,
  orbY: number,
  orbRadiusPx: number,
  pointerX: number,
  pointerY: number,
  pointerKnown: boolean,
  pressed: boolean,
  dtMs: number,
): boolean {
  const stepMs = Number.isFinite(dtMs) ? Math.max(0, dtMs) : 0;
  if (pressed) {
    acc.totalHeldMs += stepMs;
  }
  const onTarget = pressed && pointerKnown && isPointerOnTarget(pointerX, pointerY, orbX, orbY, orbRadiusPx);
  if (onTarget) {
    acc.onTargetMs += stepMs;
  }
  return onTarget;
}
