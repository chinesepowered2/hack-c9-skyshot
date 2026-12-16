import { NORMAL_TIME_SCALE } from '../engine/timescale';
import type { RankToday, ScoreSink, SubmitResult } from '../game/leaderboard';
import type { BoardChannel, BoardScore } from './protocol';
import type { BoardStore, ScoreRecord } from './store';

export interface BoardScoreSinkOptions {
  readonly store: BoardStore;
  readonly channel: BoardChannel;
  readonly now?: () => Date;
}

export function toBoardScore(record: ScoreRecord): BoardScore {
  return {
    id: record.id,
    initials: record.initials,
    score: record.score,
    dateKey: record.dateKey,
    ts: record.ts,
  };
}

export function createBoardScoreSink(options: BoardScoreSinkOptions): ScoreSink {
  const now = options.now ?? ((): Date => new Date());
  return {
    get persists() {
      return options.store.persists;
    },
    async submit(entry, context): Promise<SubmitResult> {
      const timeScale = context?.timeScale ?? NORMAL_TIME_SCALE;
      if (timeScale !== NORMAL_TIME_SCALE) {
        return { persisted: false, reason: 'test-run' };
      }
      const record = await options.store.addScore({
        initials: entry.initials,
        score: entry.score,
        rankTitle: entry.rankTitle,
        dateKey: entry.dateKey,
        ts: now().getTime(),
        stats: entry.drillStats,
      });
      const above = await options.store.countTodayAbove(entry.score, entry.dateKey);
      const total = await options.store.countToday(entry.dateKey);
      const rank: RankToday = {
        rank: above + 1,
        total,
        persisted: options.store.persists,
      };
      options.channel.post({ type: 'score', entry: toBoardScore(record) });
      return rank;
    },
  };
}
