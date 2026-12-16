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
  readonly persisted?: boolean;
}

export type NotPersistedReason = 'test-run' | 'storage-unavailable';

export interface NotPersistedResult {
  readonly persisted: false;
  readonly reason: NotPersistedReason;
}

export type SubmitResult = RankToday | NotPersistedResult | null;

export interface SubmitContext {
  readonly timeScale?: number;
}

export interface ScoreSink {
  readonly persists?: boolean;
  submit(entry: ScoreEntry, context?: SubmitContext): Promise<SubmitResult>;
}

export function isRankToday(result: SubmitResult): result is RankToday {
  return result !== null && 'rank' in result;
}

export function isNotPersistedResult(result: SubmitResult): result is NotPersistedResult {
  return result !== null && 'reason' in result;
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

export function saveBannerText(result: SubmitResult, persisted: boolean): string {
  if (isRankToday(result)) {
    return `You are #${result.rank} today`;
  }
  if (isNotPersistedResult(result)) {
    return NO_PERSIST_BANNER;
  }
  return persisted ? PERSISTED_BANNER : NO_PERSIST_BANNER;
}
