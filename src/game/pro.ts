export interface ProBenchmarks {
  readonly rifleNonzeroMedianMs: number | null;
  readonly rifleInstakillFraction: number | null;
  readonly duelMedianMs: number | null;
  readonly tradeMedianMs: number | null;
  readonly firstKillMedianMs: number | null;
}

export interface ProBenchmarkProvider {
  load(): ProBenchmarks | null;
}

export function createPlaceholderProBenchmarkProvider(): ProBenchmarkProvider {
  return {
    load() {
      return null;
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
    benchmarks.duelMedianMs !== null ||
    benchmarks.tradeMedianMs !== null ||
    benchmarks.firstKillMedianMs !== null
  );
}

export function proBenchmarkLines(benchmarks: ProBenchmarks | null): readonly string[] {
  if (benchmarks === null || !hasProBenchmarkData(benchmarks)) {
    return [];
  }
  const lines: string[] = [];
  if (benchmarks.rifleNonzeroMedianMs !== null) {
    lines.push(`Rifle nonzero median ${Math.round(benchmarks.rifleNonzeroMedianMs)} ms`);
  }
  if (benchmarks.rifleInstakillFraction !== null) {
    lines.push(`Rifle instakill ${Math.round(benchmarks.rifleInstakillFraction * 100)}%`);
  }
  if (benchmarks.duelMedianMs !== null) {
    lines.push(`Duel median ${Math.round(benchmarks.duelMedianMs)} ms`);
  }
  if (benchmarks.tradeMedianMs !== null) {
    lines.push(`Trade median ${Math.round(benchmarks.tradeMedianMs)} ms`);
  }
  if (benchmarks.firstKillMedianMs !== null) {
    lines.push(`First kill median ${Math.round(benchmarks.firstKillMedianMs)} ms`);
  }
  if (lines.length > 0) {
    lines.push('Duel time is not reaction time');
  }
  return lines;
}
