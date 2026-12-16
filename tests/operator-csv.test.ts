import { describe, expect, it } from 'vitest';
import type { ScoreRecord } from '../src/board/store';
import { buildScoresCsv, escapeCsvCell } from '../src/operator/csv';

function makeRecord(overrides: Partial<ScoreRecord> = {}): ScoreRecord {
  return {
    id: 1,
    initials: 'ABC',
    score: 1200,
    rankTitle: 'Haze',
    dateKey: '2026-12-16',
    ts: Date.UTC(2026, 11, 16, 12, 0, 0),
    stats: {
      flickHits: 3,
      flickMisses: 1,
      flickBestStreak: 2,
      reactionHits: 2,
      reactionMisses: 0,
      reactionBestMs: 240,
      reactionMedianMs: 260,
      trackCoveragePct: 55,
      trackOnTargetMs: 1100,
    },
    ...overrides,
  };
}

describe('operator CSV export', () => {
  it('escapes commas, quotes and newlines', () => {
    expect(escapeCsvCell('plain')).toBe('plain');
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"');
    expect(escapeCsvCell('line1\r\nline2')).toBe('"line1\r\nline2"');
  });

  it('builds a header and escaped rows with CRLF endings', () => {
    const csv = buildScoresCsv([
      makeRecord(),
      makeRecord({
        id: 2,
        initials: 'A"B',
        score: 900,
        rankTitle: 'Mist',
        ts: Date.UTC(2026, 11, 16, 12, 5, 0),
      }),
    ]);
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe(
      'id,initials,score,rank,date,played_at,flick_hits,reaction_hits,track_coverage_pct',
    );
    expect(lines[1]).toBe(
      '1,ABC,1200,Haze,2026-12-16,2026-12-16T12:00:00.000Z,3,2,55',
    );
    expect(lines[2]).toBe(
      '2,"A""B",900,Mist,2026-12-16,2026-12-16T12:05:00.000Z,3,2,55',
    );
    expect(lines[3]).toBe('');
    expect(csv.endsWith('\r\n')).toBe(true);
  });

  it('exports an empty board as just the header', () => {
    const csv = buildScoresCsv([]);
    expect(csv).toBe(
      'id,initials,score,rank,date,played_at,flick_hits,reaction_hits,track_coverage_pct\r\n',
    );
  });
});
