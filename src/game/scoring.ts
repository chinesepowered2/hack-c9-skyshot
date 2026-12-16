export const FLICK_BASE_POINTS = 100;
export const FLICK_SPEED_BONUS_MAX = 100;
export const FLICK_SPEED_WINDOW_MS = 800;
export const FLICK_STREAK_BONUS_STEP = 20;
export const FLICK_STREAK_BONUS_CAP_TIER = 10;
export const FLICK_MISS_PENALTY = 25;
export const FLICK_MILESTONE_EVERY = 5;

export const REACTION_FAST_MS = 150;
export const REACTION_SLOW_MS = 500;
export const REACTION_MAX_POINTS = 500;
export const REACTION_MISS_PENALTY = 20;
export const REACTION_FALSE_START_PENALTY = 50;
export const REACTION_FAST_GRADE_MS = 250;
export const REACTION_OK_GRADE_MS = 400;
export const TRACK_POINTS_PER_SECOND = 10;
export const TRACK_RING_FILL_MS = 500;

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

/**
 * Reaction trial points: linear ramp from 0 points at REACTION_SLOW_MS (500 ms)
 * to REACTION_MAX_POINTS at REACTION_FAST_MS (150 ms). Hits slower than 500 ms
 * floor at 0, hits faster than 150 ms cap at the maximum. Non-finite values score 0.
 */
export function reactionScore(reactionMs: number): number {
  if (!Number.isFinite(reactionMs)) {
    return 0;
  }
  if (reactionMs <= REACTION_FAST_MS) {
    return REACTION_MAX_POINTS;
  }
  if (reactionMs >= REACTION_SLOW_MS) {
    return 0;
  }
  const ratio = (REACTION_SLOW_MS - reactionMs) / (REACTION_SLOW_MS - REACTION_FAST_MS);
  return Math.round(REACTION_MAX_POINTS * ratio);
}

export function applyReactionMissPenalty(currentScore: number): number {
  if (!Number.isFinite(currentScore)) {
    return 0;
  }
  return Math.max(0, Math.round(currentScore) - REACTION_MISS_PENALTY);
}

export function applyReactionFalseStartPenalty(currentScore: number): number {
  if (!Number.isFinite(currentScore)) {
    return 0;
  }
  return Math.max(0, Math.round(currentScore) - REACTION_FALSE_START_PENALTY);
}

export type ReactionGrade = 'fast' | 'ok' | 'slow';

export function reactionGrade(reactionMs: number): ReactionGrade {
  if (!Number.isFinite(reactionMs)) {
    return 'slow';
  }
  if (reactionMs <= REACTION_FAST_GRADE_MS) {
    return 'fast';
  }
  if (reactionMs <= REACTION_OK_GRADE_MS) {
    return 'ok';
  }
  return 'slow';
}

export function medianReactionMs(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted: number[] = [];
  for (const value of values) {
    if (Number.isFinite(value)) {
      sorted.push(value);
    }
  }
  if (sorted.length === 0) {
    return 0;
  }
  sorted.sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return Math.round(sorted[middle] ?? 0);
  }
  const lower = sorted[middle - 1] ?? 0;
  const upper = sorted[middle] ?? 0;
  return Math.round((lower + upper) / 2);
}

/**
 * Track points: 10 points per second on target, rounded once at the end.
 */
export function trackScore(onTargetMs: number): number {
  if (!Number.isFinite(onTargetMs) || onTargetMs <= 0) {
    return 0;
  }
  return Math.round((onTargetMs / 1000) * TRACK_POINTS_PER_SECOND);
}

export function trackCoverage(onTargetMs: number, totalHeldMs: number): number {
  if (!Number.isFinite(onTargetMs) || !Number.isFinite(totalHeldMs) || totalHeldMs <= 0) {
    return 0;
  }
  return Math.min(1, Math.max(0, onTargetMs / totalHeldMs));
}

export interface ReactionStatsSnapshot {
  readonly phase: string | null;
  readonly hits: number;
  readonly misses: number;
  readonly falseStarts: number;
  readonly score: number;
  readonly lastReactionMs: number | null;
  readonly bestReactionMs: number | null;
  readonly reactionMs: readonly number[];
  readonly elapsedMs: number;
  readonly timeLeftMs: number;
}

export interface TrackStatsSnapshot {
  readonly onTargetMs: number;
  readonly totalHeldMs: number;
  readonly coverage: number;
  readonly score: number;
  readonly onTarget: boolean;
  readonly elapsedMs: number;
  readonly timeLeftMs: number;
}
