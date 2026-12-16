import rawBenchmarks from '../data/pro-benchmarks.json';

export type ProBucket = 'americas' | 'gc' | 'c9' | 'c9gc';

export interface ProBenchmarks {
  readonly rifleNonzeroMedianMs: number | null;
  readonly rifleInstakillFraction: number | null;
  readonly duelMedianMs: number | null;
  readonly tradeMedianMs: number | null;
  readonly tradeRate: number | null;
  readonly firstKillMedianMs: number | null;
}

export interface ProBenchmarkProvider {
  load(): ProBenchmarks | null;
}

export interface ProBucketOption {
  readonly bucket: ProBucket;
  readonly label: string;
}

export const PRO_BUCKET_OPTIONS: readonly ProBucketOption[] = [
  { bucket: 'americas', label: 'Pro average' },
  { bucket: 'gc', label: 'Game Changers average' },
  { bucket: 'c9', label: 'Cloud9 average' },
  { bucket: 'c9gc', label: 'Cloud9 GC average' },
];

export const PRO_STANDING_NOTE =
  'Duel time is not reaction time: pro duels include movement and crosshair placement.';

export interface ProResultsCopy {
  readonly headline: string | null;
  readonly detail: string | null;
  readonly reactionLine: string | null;
  readonly note: string;
  readonly tradeLine: string | null;
}

interface RawWeaponClassStats {
  readonly nonzero_median_ms?: number | null;
  readonly instakill_fraction?: number | null;
}

interface RawBucketData {
  readonly duel_ms_by_weapon_class?: {
    readonly rifle?: RawWeaponClassStats | null;
  } | null;
  readonly trade?: {
    readonly median_trade_ms?: number | null;
    readonly trade_rate?: number | null;
  } | null;
  readonly first_kill_ms?: {
    readonly median_ms?: number | null;
  } | null;
}

export interface ProBenchmarksData {
  readonly buckets?: Partial<Record<ProBucket, RawBucketData | null>> | null;
}

function finiteOrNull(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return value;
}

export function createProBenchmarkProvider(
  bucket: ProBucket,
  data: ProBenchmarksData = rawBenchmarks,
): ProBenchmarkProvider {
  return {
    load() {
      const buckets = data.buckets;
      const bucketData = buckets === undefined || buckets === null ? null : buckets[bucket] ?? null;
      const rifle = bucketData?.duel_ms_by_weapon_class?.rifle ?? null;
      const trade = bucketData?.trade ?? null;
      const firstKill = bucketData?.first_kill_ms ?? null;
      return {
        rifleNonzeroMedianMs: finiteOrNull(rifle?.nonzero_median_ms),
        rifleInstakillFraction: finiteOrNull(rifle?.instakill_fraction),
        duelMedianMs: null,
        tradeMedianMs: finiteOrNull(trade?.median_trade_ms),
        tradeRate: finiteOrNull(trade?.trade_rate),
        firstKillMedianMs: finiteOrNull(firstKill?.median_ms),
      };
    },
  };
}

export function hasProBenchmarkData(benchmarks: ProBenchmarks | null): boolean {
  if (benchmarks === null) {
    return false;
  }
  return (
    benchmarks.rifleNonzeroMedianMs !== null ||
    benchmarks.rifleInstakillFraction !== null ||
    benchmarks.tradeMedianMs !== null ||
    benchmarks.tradeRate !== null ||
    benchmarks.firstKillMedianMs !== null
  );
}

export function formatProPercent(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}

export function formatProDuelSeconds(ms: number): string {
  const hundredths = Math.round(ms / 10);
  return `${(hundredths / 100).toFixed(2)} s`;
}

export function formatProTradeSeconds(ms: number): string {
  const tenths = Math.round(ms / 100);
  return `${(tenths / 10).toFixed(1)} s`;
}

export function buildProResultsCopy(
  benchmarks: ProBenchmarks | null,
  medianReactionMs: number | null,
): ProResultsCopy {
  const data = benchmarks !== null && hasProBenchmarkData(benchmarks) ? benchmarks : null;
  const headline =
    data !== null && data.rifleInstakillFraction !== null
      ? `Pros end ${formatProPercent(data.rifleInstakillFraction)} of rifle duels in one shot.`
      : null;
  const detail =
    data !== null && data.rifleNonzeroMedianMs !== null
      ? `The rest are settled in about ${formatProDuelSeconds(data.rifleNonzeroMedianMs)}.`
      : null;
  const reactionLine =
    medianReactionMs !== null && Number.isFinite(medianReactionMs)
      ? `Your typical reaction click: ${Math.round(medianReactionMs)} ms`
      : null;
  const tradeLine =
    data !== null && data.tradeRate !== null && data.tradeMedianMs !== null
      ? `${formatProPercent(data.tradeRate)} of pro kills get traded, usually within ${formatProTradeSeconds(data.tradeMedianMs)}.`
      : null;
  return {
    headline,
    detail,
    reactionLine,
    note: PRO_STANDING_NOTE,
    tradeLine,
  };
}

export function buildProAttractLine(benchmarks: ProBenchmarks | null): string | null {
  if (benchmarks === null || benchmarks.rifleInstakillFraction === null) {
    return null;
  }
  if (!Number.isFinite(benchmarks.rifleInstakillFraction)) {
    return null;
  }
  return `${formatProPercent(benchmarks.rifleInstakillFraction)} of pro rifle duels end in one shot. Can you?`;
}
