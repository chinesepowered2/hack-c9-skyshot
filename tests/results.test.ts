import { describe, expect, it } from 'vitest';
import { createRunState } from '../src/engine/scenes';
import type { ScoreEntry, ScoreSink } from '../src/game/leaderboard';
import {
  buildScoreEntry,
  createNoopScoreSink,
  localDateKey,
  NO_PERSIST_BANNER,
  PERSISTED_BANNER,
  saveBannerText,
  sinkPersists,
} from '../src/game/leaderboard';
import {
  buildProAttractLine,
  buildProResultsCopy,
  createProBenchmarkProvider,
  formatProDuelSeconds,
  formatProPercent,
  hasProBenchmarkData,
  PRO_STANDING_NOTE,
} from '../src/game/pro';
import { bestReactionMs, summarizeRun, totalScore } from '../src/game/scoring';

function sampleRun() {
  const run = createRunState(4242);
  run.score = 3700;
  run.drills.flick.hits = 10;
  run.drills.flick.misses = 2;
  run.drills.flick.bestStreak = 7;
  run.drills.reaction.hits = 3;
  run.drills.reaction.misses = 1;
  run.drills.reaction.reactionMs.push(420, 180, 300, 999);
  run.drills.track.onTargetMs = 14600;
  run.drills.track.totalHeldMs = 20000;
  run.drills.track.coverage = 0.73;
  return run;
}

describe('results scoring', () => {
  it('returns the rounded non-negative total score', () => {
    const run = createRunState(1);
    run.score = 1234.6;
    expect(totalScore(run)).toBe(1235);
    run.score = -50;
    expect(totalScore(run)).toBe(0);
    run.score = Number.NaN;
    expect(totalScore(run)).toBe(0);
  });

  it('summarizes run records without recomputing gameplay', () => {
    const summary = summarizeRun(sampleRun());
    expect(summary.totalScore).toBe(3700);
    expect(summary.rankTitle).toBe('Nimbus');
    expect(summary.rankIndex).toBe(5);
    expect(summary.accuracyPct).toBe(81);
    expect(summary.bestReactionMs).toBe(180);
    expect(summary.medianReactionMs).toBe(360);
    expect(summary.bestFlickStreak).toBe(7);
    expect(summary.trackCoveragePct).toBe(73);
    expect(summary.seed).toBe(4242);
    expect(summary.drillStats).toEqual({
      flickHits: 10,
      flickMisses: 2,
      flickBestStreak: 7,
      reactionHits: 3,
      reactionMisses: 1,
      reactionBestMs: 180,
      reactionMedianMs: 360,
      trackCoveragePct: 73,
      trackOnTargetMs: 14600,
    });
  });

  it('reports null reaction values when no trials were recorded', () => {
    const summary = summarizeRun(createRunState(7));
    expect(summary.bestReactionMs).toBeNull();
    expect(summary.medianReactionMs).toBeNull();
    expect(summary.accuracyPct).toBe(0);
    expect(summary.rankTitle).toBe('Haze');
    expect(bestReactionMs([Number.NaN, 250, -5, 180])).toBe(180);
    expect(bestReactionMs([])).toBeNull();
  });
});

describe('pro benchmark provider', () => {
  it('maps each real bucket from the bundled aggregates', () => {
    expect(createProBenchmarkProvider('americas').load()).toEqual({
      rifleNonzeroMedianMs: 270,
      rifleInstakillFraction: 0.5292,
      duelMedianMs: null,
      tradeMedianMs: 1355,
      tradeRate: 0.2435,
      firstKillMedianMs: 24788,
    });
    expect(createProBenchmarkProvider('gc').load()).toEqual({
      rifleNonzeroMedianMs: 291,
      rifleInstakillFraction: 0.5406,
      duelMedianMs: null,
      tradeMedianMs: 1430,
      tradeRate: 0.2362,
      firstKillMedianMs: 20038,
    });
    expect(createProBenchmarkProvider('c9').load()).toEqual({
      rifleNonzeroMedianMs: 270,
      rifleInstakillFraction: 0.5137,
      duelMedianMs: null,
      tradeMedianMs: 1264,
      tradeRate: 0.2498,
      firstKillMedianMs: 26750,
    });
    expect(createProBenchmarkProvider('c9gc').load()).toEqual({
      rifleNonzeroMedianMs: 285,
      rifleInstakillFraction: 0.492,
      duelMedianMs: null,
      tradeMedianMs: 1484,
      tradeRate: 0.2495,
      firstKillMedianMs: 18179,
    });
  });

  it('returns null fields for missing buckets and classes', () => {
    const missingBucket = createProBenchmarkProvider('americas', { buckets: {} });
    expect(missingBucket.load()).toEqual({
      rifleNonzeroMedianMs: null,
      rifleInstakillFraction: null,
      duelMedianMs: null,
      tradeMedianMs: null,
      tradeRate: null,
      firstKillMedianMs: null,
    });
    expect(hasProBenchmarkData(missingBucket.load())).toBe(false);

    const missingRifle = createProBenchmarkProvider('c9', {
      buckets: {
        c9: {
          duel_ms_by_weapon_class: {},
          trade: { median_trade_ms: 1200, trade_rate: 0.2 },
          first_kill_ms: { median_ms: 5000 },
        },
      },
    });
    expect(missingRifle.load()).toEqual({
      rifleNonzeroMedianMs: null,
      rifleInstakillFraction: null,
      duelMedianMs: null,
      tradeMedianMs: 1200,
      tradeRate: 0.2,
      firstKillMedianMs: 5000,
    });

    const nullBucket = createProBenchmarkProvider('gc', { buckets: { gc: null } });
    expect(nullBucket.load()?.tradeRate ?? null).toBeNull();
  });

  it('formats honest copy from real values', () => {
    const benchmarks = createProBenchmarkProvider('americas').load();
    expect(benchmarks).not.toBeNull();
    if (benchmarks === null) {
      throw new Error('Missing americas benchmarks');
    }
    const copy = buildProResultsCopy(benchmarks, 360);
    expect(copy.headline).toBe('Pros end 53% of rifle duels in one shot.');
    expect(copy.detail).toBe('The rest are settled in about 0.27 s.');
    expect(copy.reactionLine).toBe('Your typical reaction click: 360 ms');
    expect(copy.note).toBe(PRO_STANDING_NOTE);
    expect(copy.tradeLine).toBe('24% of pro kills get traded, usually within 1.4 s.');
    expect(buildProAttractLine(benchmarks)).toBe(
      '53% of pro rifle duels end in one shot. Can you?',
    );
  });

  it('omits the reaction line without hits and never renders duelMedianMs', () => {
    const copy = buildProResultsCopy(
      {
        rifleNonzeroMedianMs: 270,
        rifleInstakillFraction: 0.5292,
        duelMedianMs: 9999,
        tradeMedianMs: 1355,
        tradeRate: 0.2435,
        firstKillMedianMs: 24788,
      },
      null,
    );
    expect(copy.reactionLine).toBeNull();
    expect(JSON.stringify(copy)).not.toContain('9999');
    expect(JSON.stringify(copy)).not.toContain('Duel median');
  });

  it('rounds fractions and milliseconds for display', () => {
    expect(formatProPercent(0.5292)).toBe('53%');
    expect(formatProDuelSeconds(270)).toBe('0.27 s');
    expect(buildProAttractLine(null)).toBeNull();
    expect(buildProResultsCopy(null, null)).toEqual({
      headline: null,
      detail: null,
      reactionLine: null,
      note: PRO_STANDING_NOTE,
      tradeLine: null,
    });
  });
});

describe('score sink contract', () => {
  it('builds a complete local-date entry', () => {
    const summary = summarizeRun(sampleRun());
    const entry = buildScoreEntry(summary, ' sky ', new Date(2026, 11, 16, 2, 24));
    expect(entry.initials).toBe('SKY');
    expect(entry.score).toBe(3700);
    expect(entry.rankTitle).toBe('Nimbus');
    expect(entry.dateKey).toBe('2026-12-16');
    expect(entry.drillStats).toEqual(summary.drillStats);
    expect(localDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('persists through a fake sink and returns the daily rank', async () => {
    const entries: ScoreEntry[] = [];
    const fake: ScoreSink = {
      persists: true,
      submit(entry) {
        entries.push(entry);
        return Promise.resolve({ rank: 2, total: 9 });
      },
    };
    const summary = summarizeRun(sampleRun());
    const entry = buildScoreEntry(summary, 'SKY', new Date(2026, 11, 16));
    const rank = await fake.submit(entry);
    expect(entries).toEqual([entry]);
    expect(rank).toEqual({ rank: 2, total: 9 });
    expect(sinkPersists(fake)).toBe(true);
  });

  it('is honest about the no-op sink and save banners', async () => {
    const sink = createNoopScoreSink();
    const summary = summarizeRun(sampleRun());
    const entry = buildScoreEntry(summary, 'SKY', new Date(2026, 11, 16));
    expect(await sink.submit(entry)).toBeNull();
    expect(sinkPersists(sink)).toBe(false);
    expect(sinkPersists({ submit: () => Promise.resolve(null) })).toBe(false);
    expect(saveBannerText(null, false)).toBe(NO_PERSIST_BANNER);
    expect(saveBannerText(null, true)).toBe(PERSISTED_BANNER);
    expect(saveBannerText({ rank: 3, total: 10 }, false)).toBe('You are #3 today');
  });
});
