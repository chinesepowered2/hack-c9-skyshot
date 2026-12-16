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
  createPlaceholderProBenchmarkProvider,
  hasProBenchmarkData,
  proBenchmarkLines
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

describe('pro benchmark seam', () => {
  it('returns no data and no fake lines with the placeholder provider', () => {
    const provider = createPlaceholderProBenchmarkProvider();
    const benchmarks = provider.load();
    expect(benchmarks).toBeNull();
    expect(hasProBenchmarkData(benchmarks)).toBe(false);
    expect(proBenchmarkLines(benchmarks)).toEqual([]);
  });

  it('formats real aggregate lines honestly when data exists', () => {
    const lines = proBenchmarkLines({
      rifleNonzeroMedianMs: 180,
      rifleInstakillFraction: 0.25,
      duelMedianMs: 420,
      tradeMedianMs: null,
      firstKillMedianMs: null,
    });
    expect(lines).toEqual([
      'Rifle nonzero median 180 ms',
      'Rifle instakill 25%',
      'Duel median 420 ms',
      'Duel time is not reaction time',
    ]);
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
