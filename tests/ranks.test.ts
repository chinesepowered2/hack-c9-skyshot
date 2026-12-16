import { describe, expect, it } from 'vitest';
import {
  nextRankMinScore,
  RANK_THRESHOLDS,
  RANK_TITLES,
  rankForScore,
  rankIndexForScore,
  rankMinScore,
} from '../src/game/ranks';

describe('rank scale', () => {
  it('has thresholds for every title in ascending order', () => {
    expect(RANK_THRESHOLDS.map((entry) => entry.title)).toEqual([...RANK_TITLES]);
    for (let i = 1; i < RANK_THRESHOLDS.length; i += 1) {
      const previous = RANK_THRESHOLDS[i - 1];
      const current = RANK_THRESHOLDS[i];
      if (previous === undefined || current === undefined) {
        throw new Error('missing threshold');
      }
      expect(current.minScore).toBeGreaterThan(previous.minScore);
    }
  });

  it('maps every threshold boundary to the expected rank', () => {
    for (let i = 0; i < RANK_THRESHOLDS.length; i += 1) {
      const threshold = RANK_THRESHOLDS[i];
      if (threshold === undefined) {
        throw new Error('missing threshold');
      }
      expect(rankForScore(threshold.minScore)).toBe(threshold.title);
      expect(rankIndexForScore(threshold.minScore)).toBe(i);
      expect(rankMinScore(i)).toBe(threshold.minScore);
      if (i > 0) {
        const previous = RANK_THRESHOLDS[i - 1];
        if (previous === undefined) {
          throw new Error('missing previous threshold');
        }
        expect(rankForScore(threshold.minScore - 1)).toBe(previous.title);
        expect(rankIndexForScore(threshold.minScore - 1)).toBe(i - 1);
      }
    }
  });

  it('treats negative and non-finite scores as Haze', () => {
    expect(rankForScore(-100)).toBe('Haze');
    expect(rankForScore(Number.NaN)).toBe('Haze');
    expect(rankForScore(Number.POSITIVE_INFINITY)).toBe('Haze');
    expect(rankIndexForScore(Number.NEGATIVE_INFINITY)).toBe(0);
  });

  it('keeps Cloud 9 hard and reports the next rank threshold', () => {
    const cloudNine = RANK_THRESHOLDS[RANK_THRESHOLDS.length - 1];
    if (cloudNine === undefined) {
      throw new Error('missing Cloud 9 threshold');
    }
    expect(cloudNine.title).toBe('Cloud 9');
    expect(cloudNine.minScore).toBe(10000);
    expect(rankForScore(cloudNine.minScore - 1)).toBe('Tempest');
    expect(nextRankMinScore(0)).toBe(400);
    expect(nextRankMinScore(cloudNine.minScore)).toBeNull();
    expect(rankMinScore(-1)).toBe(0);
    expect(rankMinScore(99)).toBe(0);
  });
});
