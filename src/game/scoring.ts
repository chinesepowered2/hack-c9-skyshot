export const FLICK_BASE_POINTS = 100;
export const FLICK_SPEED_BONUS_MAX = 100;
export const FLICK_SPEED_WINDOW_MS = 800;
export const FLICK_STREAK_BONUS_STEP = 20;
export const FLICK_STREAK_BONUS_CAP_TIER = 10;
export const FLICK_MISS_PENALTY = 25;
export const FLICK_MILESTONE_EVERY = 5;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function speedBonus(hitTimeMs: number): number {
  if (!Number.isFinite(hitTimeMs)) {
    return 0;
  }
  const clamped = clamp(hitTimeMs, 0, FLICK_SPEED_WINDOW_MS);
  const ratio = 1 - clamped / FLICK_SPEED_WINDOW_MS;
  return Math.round(FLICK_SPEED_BONUS_MAX * ratio);
}

export function streakBonus(streak: number): number {
  if (!Number.isFinite(streak) || streak <= 1) {
    return 0;
  }
  const tier = Math.min(Math.floor(streak) - 1, FLICK_STREAK_BONUS_CAP_TIER);
  return Math.max(0, tier) * FLICK_STREAK_BONUS_STEP;
}

export function scoreHit(hitTimeMs: number, streakAfterHit: number): number {
  return FLICK_BASE_POINTS + speedBonus(hitTimeMs) + streakBonus(streakAfterHit);
}

export function applyMissPenalty(currentScore: number): number {
  if (!Number.isFinite(currentScore)) {
    return 0;
  }
  return Math.max(0, Math.round(currentScore) - FLICK_MISS_PENALTY);
}

export function isStreakMilestone(streak: number): boolean {
  return streak > 0 && streak % FLICK_MILESTONE_EVERY === 0;
}

export interface FlickStatsSnapshot {
  readonly hits: number;
  readonly misses: number;
  readonly score: number;
  readonly streak: number;
  readonly bestStreak: number;
  readonly accuracyPct: number;
  readonly avgHitTimeMs: number;
  readonly elapsedMs: number;
  readonly timeLeftMs: number;
}

export function accuracyPercent(hits: number, misses: number): number {
  const total = hits + misses;
  if (total <= 0) {
    return 0;
  }
  return Math.round((hits / total) * 100);
}

export function averageHitTimeMs(totalHitTimeMs: number, hits: number): number {
  if (hits <= 0) {
    return 0;
  }
  return Math.round(totalHitTimeMs / hits);
}
