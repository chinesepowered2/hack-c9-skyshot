import { describe, expect, it } from 'vitest';
import { createRng } from '../src/engine/rng';
import {
  nextReactionWaitMs,
  pickReactionTarget,
  REACTION_TARGET_MARGIN_BOTTOM,
  REACTION_TARGET_MARGIN_TOP,
  REACTION_TARGET_MARGIN_X,
  REACTION_TARGET_RADIUS,
  REACTION_WAIT_MAX_MS,
  REACTION_WAIT_MIN_MS,
} from '../src/game/reaction';
import {
  applyReactionFalseStartPenalty,
  applyReactionMissPenalty,
  medianReactionMs,
  REACTION_FALSE_START_PENALTY,
  REACTION_FAST_MS,
  REACTION_MAX_POINTS,
  REACTION_MISS_PENALTY,
  REACTION_SLOW_MS,
  reactionGrade,
  reactionScore,
} from '../src/game/scoring';

describe('reaction scoring', () => {
  it('is monotonic: faster hits never score lower', () => {
    let previous = reactionScore(REACTION_FAST_MS);
    for (let ms = REACTION_FAST_MS; ms <= REACTION_SLOW_MS + 100; ms += 5) {
      const current = reactionScore(ms);
      expect(current).toBeLessThanOrEqual(previous);
      previous = current;
    }
  });

  it('caps at the maximum for fast hits and floors at zero for slow hits', () => {
    expect(reactionScore(REACTION_FAST_MS)).toBe(REACTION_MAX_POINTS);
    expect(reactionScore(0)).toBe(REACTION_MAX_POINTS);
    expect(reactionScore(REACTION_SLOW_MS)).toBe(0);
    expect(reactionScore(REACTION_SLOW_MS + 250)).toBe(0);
    expect(reactionScore(Number.NaN)).toBe(0);
    expect(reactionScore(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('scales linearly between the fast and slow bounds', () => {
    const midpoint = (REACTION_FAST_MS + REACTION_SLOW_MS) / 2;
    expect(reactionScore(midpoint)).toBe(Math.round(REACTION_MAX_POINTS / 2));
    expect(reactionScore(200)).toBeGreaterThan(reactionScore(300));
    expect(reactionScore(300)).toBeGreaterThan(reactionScore(450));
  });

  it('applies false-start and miss penalties without going negative', () => {
    expect(applyReactionFalseStartPenalty(0)).toBe(0);
    expect(applyReactionFalseStartPenalty(REACTION_FALSE_START_PENALTY - 1)).toBe(0);
    expect(applyReactionFalseStartPenalty(500)).toBe(500 - REACTION_FALSE_START_PENALTY);
    expect(applyReactionFalseStartPenalty(Number.NaN)).toBe(0);

    expect(applyReactionMissPenalty(0)).toBe(0);
    expect(applyReactionMissPenalty(10)).toBe(0);
    expect(applyReactionMissPenalty(100)).toBe(100 - REACTION_MISS_PENALTY);
  });

  it('grades reaction times from fast to slow', () => {
    expect(reactionGrade(120)).toBe('fast');
    expect(reactionGrade(250)).toBe('fast');
    expect(reactionGrade(320)).toBe('ok');
    expect(reactionGrade(400)).toBe('ok');
    expect(reactionGrade(520)).toBe('slow');
    expect(reactionGrade(Number.NaN)).toBe('slow');
  });

  it('computes a median reaction time', () => {
    expect(medianReactionMs([])).toBe(0);
    expect(medianReactionMs([300])).toBe(300);
    expect(medianReactionMs([400, 200, 300])).toBe(300);
    expect(medianReactionMs([400, 200, 300, 100])).toBe(250);
  });
});

describe('reaction wait and target generation', () => {
  it('keeps waits inside the configured bounds across many draws', () => {
    const rng = createRng(1234);
    for (let i = 0; i < 5000; i += 1) {
      const wait = nextReactionWaitMs(rng);
      expect(wait).toBeGreaterThanOrEqual(REACTION_WAIT_MIN_MS);
      expect(wait).toBeLessThanOrEqual(REACTION_WAIT_MAX_MS);
    }
  });

  it('is deterministic for the same seed and varies across seeds', () => {
    const a = createRng(777);
    const b = createRng(777);
    const c = createRng(778);
    const waitsA: number[] = [];
    const waitsB: number[] = [];
    const waitsC: number[] = [];
    for (let i = 0; i < 10; i += 1) {
      waitsA.push(nextReactionWaitMs(a));
      waitsB.push(nextReactionWaitMs(b));
      waitsC.push(nextReactionWaitMs(c));
    }
    expect(waitsA).toEqual(waitsB);
    expect(waitsA).not.toEqual(waitsC);
    const distinct = new Set(waitsA.map((value) => Math.round(value)));
    expect(distinct.size).toBeGreaterThan(5);
  });

  it('picks targets inside the safe margins', () => {
    const rng = createRng(99);
    for (let i = 0; i < 2000; i += 1) {
      const target = pickReactionTarget(rng);
      expect(target.nx).toBeGreaterThanOrEqual(REACTION_TARGET_MARGIN_X);
      expect(target.nx).toBeLessThanOrEqual(1 - REACTION_TARGET_MARGIN_X);
      expect(target.ny).toBeGreaterThanOrEqual(REACTION_TARGET_MARGIN_TOP);
      expect(target.ny).toBeLessThanOrEqual(1 - REACTION_TARGET_MARGIN_BOTTOM);
      expect(target.r).toBe(REACTION_TARGET_RADIUS);
    }
  });
});
