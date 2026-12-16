import { describe, expect, it } from 'vitest';
import {
  FLICK_BASE_POINTS,
  FLICK_MISS_PENALTY,
  FLICK_SPEED_BONUS_MAX,
  FLICK_SPEED_WINDOW_MS,
  accuracyPercent,
  applyMissPenalty,
  averageHitTimeMs,
  isStreakMilestone,
  scoreHit,
  speedBonus,
  streakBonus,
} from '../src/game/scoring';

describe('flick scoring', () => {
  it('rewards faster hits at least as much as slower hits', () => {
    expect(scoreHit(0, 1)).toBeGreaterThanOrEqual(scoreHit(250, 1));
    expect(scoreHit(250, 1)).toBeGreaterThanOrEqual(scoreHit(600, 1));
    expect(scoreHit(600, 1)).toBeGreaterThanOrEqual(scoreHit(FLICK_SPEED_WINDOW_MS, 1));
    expect(scoreHit(FLICK_SPEED_WINDOW_MS, 1)).toBe(scoreHit(FLICK_SPEED_WINDOW_MS + 500, 1));
    expect(speedBonus(0)).toBe(FLICK_SPEED_BONUS_MAX);
    expect(speedBonus(FLICK_SPEED_WINDOW_MS)).toBe(0);
  });

  it('grows the streak bonus and caps it', () => {
    expect(streakBonus(1)).toBe(0);
    expect(streakBonus(2)).toBeGreaterThan(streakBonus(1));
    expect(streakBonus(5)).toBeGreaterThan(streakBonus(4));
    expect(streakBonus(10)).toBeGreaterThan(streakBonus(9));
    expect(streakBonus(11)).toBeGreaterThan(streakBonus(10));
    expect(streakBonus(12)).toBe(streakBonus(11));
    expect(streakBonus(50)).toBe(streakBonus(11));
  });

  it('adds base, speed and streak components', () => {
    expect(scoreHit(0, 1)).toBe(FLICK_BASE_POINTS + FLICK_SPEED_BONUS_MAX);
    expect(scoreHit(400, 3)).toBe(FLICK_BASE_POINTS + speedBonus(400) + streakBonus(3));
  });

  it('never lets the score fall below zero on a miss', () => {
    expect(applyMissPenalty(0)).toBe(0);
    expect(applyMissPenalty(10)).toBe(0);
    expect(applyMissPenalty(FLICK_MISS_PENALTY)).toBe(0);
    expect(applyMissPenalty(100)).toBe(100 - FLICK_MISS_PENALTY);
  });

  it('flags every fifth streak as a milestone', () => {
    expect(isStreakMilestone(0)).toBe(false);
    expect(isStreakMilestone(4)).toBe(false);
    expect(isStreakMilestone(5)).toBe(true);
    expect(isStreakMilestone(10)).toBe(true);
    expect(isStreakMilestone(11)).toBe(false);
  });

  it('computes accuracy and average hit time safely', () => {
    expect(accuracyPercent(0, 0)).toBe(0);
    expect(accuracyPercent(3, 1)).toBe(75);
    expect(averageHitTimeMs(0, 0)).toBe(0);
    expect(averageHitTimeMs(900, 2)).toBe(450);
  });
});
