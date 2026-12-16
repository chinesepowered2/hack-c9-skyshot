import type { DrillStatsSummary, ResultsSummary } from './scoring';
import type { RankTitle } from './ranks';

export const PERSISTED_BANNER = 'Score saved at the booth board';
export const NO_PERSIST_BANNER = 'GG! Back to the sky in a moment';

export interface ScoreEntry {
  readonly initials: string;
  readonly score: number;
  readonly rankTitle: RankTitle;
  readonly dateKey: string;
  readonly drillStats: DrillStatsSummary;
}

export interface RankToday {
  readonly rank: number;
  readonly total: number;
}

export interface ScoreSink {
  readonly persists?: boolean;
  submit(entry: ScoreEntry): Promise<RankToday | null>;
}

export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildScoreEntry(
  summary: ResultsSummary,
  initials: string,
  date: Date,
): ScoreEntry {
  return {
    initials: initials.trim().toUpperCase(),
    score: summary.totalScore,
    rankTitle: summary.rankTitle,
    dateKey: localDateKey(date),
    drillStats: summary.drillStats,
  };
}

export function createNoopScoreSink(): ScoreSink {
  return {
    persists: false,
    submit() {
      return Promise.resolve(null);
    },
  };
}

export function sinkPersists(sink: ScoreSink): boolean {
  return sink.persists === true;
}

export function saveBannerText(rankToday: RankToday | null, persisted: boolean): string {
  if (rankToday !== null) {
    return `You are #${rankToday.rank} today`;
  }
  return persisted ? PERSISTED_BANNER : NO_PERSIST_BANNER;
}
