import type { ScoreRecord } from '../board/store';

const CSV_HEADER = [
  'id',
  'initials',
  'score',
  'rank',
  'date',
  'played_at',
  'flick_hits',
  'reaction_hits',
  'track_coverage_pct',
];

export function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

function formatPlayedAt(ts: number): string {
  const date = new Date(ts);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

export function buildScoresCsv(records: readonly ScoreRecord[]): string {
  const lines = [CSV_HEADER.map(escapeCsvCell).join(',')];
  for (const record of records) {
    const cells = [
      String(record.id),
      record.initials,
      String(record.score),
      record.rankTitle,
      record.dateKey,
      formatPlayedAt(record.ts),
      String(record.stats.flickHits),
      String(record.stats.reactionHits),
      String(record.stats.trackCoveragePct),
    ];
    lines.push(cells.map(escapeCsvCell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}
