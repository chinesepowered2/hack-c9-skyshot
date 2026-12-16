import 'fake-indexeddb/auto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FAST_TIME_SCALE, NORMAL_TIME_SCALE } from '../src/engine/timescale';
import type { ScoreEntry } from '../src/game/leaderboard';
import { isNotPersistedResult, isRankToday } from '../src/game/leaderboard';
import type { BoardChannel, BoardMessage } from '../src/board/protocol';
import { parseBoardMessage } from '../src/board/protocol';
import { createBoardScoreSink } from '../src/board/sink';
import type { BoardStore, NewScoreRecord } from '../src/board/store';
import {
  createMemoryStore,
  DEFAULT_EVENT_NAME,
  openBoardStore,
  wrapWithMemoryFallback,
} from '../src/board/store';

function makeStats(): ScoreEntry['drillStats'] {
  return {
    flickHits: 3,
    flickMisses: 1,
    flickBestStreak: 2,
    reactionHits: 2,
    reactionMisses: 0,
    reactionBestMs: 240,
    reactionMedianMs: 260,
    trackCoveragePct: 55,
    trackOnTargetMs: 1100,
  };
}

function makeEntry(overrides: Partial<NewScoreRecord> = {}): NewScoreRecord {
  return {
    initials: 'ABC',
    score: 100,
    rankTitle: 'Haze',
    dateKey: '2026-12-16',
    ts: 1000,
    stats: makeStats(),
    ...overrides,
  };
}

function makeScoreEntry(score: number, dateKey: string): ScoreEntry {
  return {
    initials: 'ABC',
    score,
    rankTitle: 'Haze',
    dateKey,
    drillStats: makeStats(),
  };
}

function createCapturingChannel(): { channel: BoardChannel; messages: BoardMessage[] } {
  const messages: BoardMessage[] = [];
  return {
    messages,
    channel: {
      supported: true,
      post(message) {
        messages.push(message);
      },
      close() {
        return undefined;
      },
    },
  };
}

async function clearStore(store: BoardStore): Promise<void> {
  const records = await store.exportAll();
  for (const record of records) {
    await store.removeScore(record.id);
  }
}

describe('memory board store', () => {
  it('supports CRUD, daily filtering, rank counting and meta', async () => {
    const store = createMemoryStore(true);
    expect(store.persists).toBe(true);
    expect(await store.getMeta()).toEqual({
      eventName: DEFAULT_EVENT_NAME,
      pinHash: null,
      pinSalt: null,
      soundMuted: false,
      reducedMotion: false,
      sessionsPlayed: 0,
    });

    const first = await store.addScore(makeEntry({ initials: 'ONE', score: 300, ts: 1000 }));
    const second = await store.addScore(
      makeEntry({ initials: 'TWO', score: 500, dateKey: '2026-12-17', ts: 2000 }),
    );
    await store.addScore(makeEntry({ initials: 'THR', score: 300, ts: 1500 }));

    expect(await store.countToday('2026-12-16')).toBe(2);
    expect(await store.countToday('2026-12-17')).toBe(1);
    expect(await store.countTodayAbove(300, '2026-12-16')).toBe(0);
    expect(await store.countTodayAbove(200, '2026-12-16')).toBe(2);
    expect(await store.countTodayAbove(400, '2026-12-16')).toBe(0);

    const today = await store.topToday('2026-12-16', 10);
    expect(today.map((record) => record.initials)).toEqual(['ONE', 'THR']);
    const nextDay = await store.topToday('2026-12-17', 10);
    expect(nextDay.map((record) => record.initials)).toEqual(['TWO']);
    const allTime = await store.topAllTime(10);
    expect(allTime.map((record) => record.initials)).toEqual(['TWO', 'ONE', 'THR']);

    await store.removeScore(first.id);
    expect(await store.countToday('2026-12-16')).toBe(1);

    await store.clearToday('2026-12-17');
    expect(await store.countToday('2026-12-17')).toBe(0);
    expect((await store.topAllTime(10)).map((record) => record.initials)).toEqual(['THR']);

    await store.setMeta({ eventName: 'Cloud9 Night', pinHash: 'abcd' });
    expect(await store.getMeta()).toEqual({
      eventName: 'Cloud9 Night',
      pinHash: 'abcd',
      pinSalt: null,
      soundMuted: false,
      reducedMotion: false,
      sessionsPlayed: 0,
    });
    await store.setMeta({ pinHash: null });
    expect(await store.getMeta()).toEqual({
      eventName: 'Cloud9 Night',
      pinHash: null,
      pinSalt: null,
      soundMuted: false,
      reducedMotion: false,
      sessionsPlayed: 0,
    });
    expect(second.initials).toBe('TWO');
  });
});

describe('indexeddb board store', () => {
  let store: BoardStore;

  beforeAll(async () => {
    store = await openBoardStore();
  });

  beforeEach(async () => {
    await clearStore(store);
  });

  it('persists scores and filters by local dateKey across midnight rollover', async () => {
    expect(store.persists).toBe(true);
    const first = await store.addScore(makeEntry({ initials: 'DAY', score: 250, ts: 1000 }));
    const second = await store.addScore(
      makeEntry({ initials: 'NXT', score: 400, dateKey: '2026-12-17', ts: 2000 }),
    );

    expect(await store.countToday('2026-12-16')).toBe(1);
    expect(await store.countTodayAbove(200, '2026-12-16')).toBe(1);
    expect(await store.countTodayAbove(250, '2026-12-16')).toBe(0);
    expect(await store.countTodayAbove(300, '2026-12-17')).toBe(1);

    const today = await store.topToday('2026-12-16', 10);
    expect(today.map((record) => record.id)).toEqual([first.id]);
    const nextDay = await store.topToday('2026-12-17', 10);
    expect(nextDay.map((record) => record.id)).toEqual([second.id]);
    const allTime = await store.topAllTime(10);
    expect(allTime.map((record) => record.initials)).toEqual(['NXT', 'DAY']);

    await store.clearToday('2026-12-16');
    expect(await store.countToday('2026-12-16')).toBe(0);
    expect((await store.topAllTime(10)).map((record) => record.initials)).toEqual(['NXT']);

    await store.removeScore(second.id);
    expect(await store.exportAll()).toEqual([]);

    expect(await store.getMeta()).toEqual({
      eventName: DEFAULT_EVENT_NAME,
      pinHash: null,
      pinSalt: null,
      soundMuted: false,
      reducedMotion: false,
      sessionsPlayed: 0,
    });
    await store.setMeta({ eventName: 'Booth Night', pinHash: 'hash' });
    expect(await store.getMeta()).toEqual({
      eventName: 'Booth Night',
      pinHash: 'hash',
      pinSalt: null,
      soundMuted: false,
      reducedMotion: false,
      sessionsPlayed: 0,
    });
  });

  it('persists operator settings, PIN salt and session counter', async () => {
    await store.setMeta({
      pinHash: 'abc123',
      pinSalt: 'salt456',
      soundMuted: true,
      reducedMotion: true,
      sessionsPlayed: 7,
    });
    expect(await store.getMeta()).toEqual({
      eventName: 'Booth Night',
      pinHash: 'abc123',
      pinSalt: 'salt456',
      soundMuted: true,
      reducedMotion: true,
      sessionsPlayed: 7,
    });
    await store.setMeta({ pinHash: null, pinSalt: null, sessionsPlayed: -3 });
    expect(await store.getMeta()).toEqual({
      eventName: 'Booth Night',
      pinHash: null,
      pinSalt: null,
      soundMuted: true,
      reducedMotion: true,
      sessionsPlayed: 0,
    });
  });

  it('sorts ties by earlier timestamp and keeps limits', async () => {
    await store.addScore(makeEntry({ initials: 'LATE', score: 500, ts: 2000 }));
    await store.addScore(makeEntry({ initials: 'EARL', score: 500, ts: 1000 }));
    await store.addScore(makeEntry({ initials: 'LOWR', score: 100, ts: 500 }));
    const top = await store.topToday('2026-12-16', 2);
    expect(top.map((record) => record.initials)).toEqual(['EARL', 'LATE']);
  });
});

describe('fallback store', () => {
  it('falls back to memory when the primary store fails', async () => {
    const base = createMemoryStore(true);
    const existing = await base.addScore(makeEntry({ initials: 'OLD', score: 50 }));
    const failing: BoardStore = {
      ...base,
      addScore() {
        return Promise.reject(new Error('quota exceeded'));
      },
    };
    const wrapped = wrapWithMemoryFallback(failing);
    expect(wrapped.persists).toBe(true);
    const added = await wrapped.addScore(makeEntry({ initials: 'NEW', score: 700 }));
    expect(wrapped.persists).toBe(false);
    const today = await wrapped.topToday('2026-12-16', 10);
    expect(today.map((record) => record.initials)).toEqual(['NEW', 'OLD']);
    expect(existing.initials).toBe('OLD');
    expect((await wrapped.exportAll()).map((record) => record.initials)).toEqual(['OLD', 'NEW']);
    expect(added.score).toBe(700);
  });

  it('returns an in-memory store when IndexedDB is unavailable', async () => {
    const store = await openBoardStore(null);
    expect(store.persists).toBe(false);
    await store.addScore(makeEntry({ initials: 'MEM', score: 120 }));
    expect((await store.topToday('2026-12-16', 10)).map((record) => record.initials)).toEqual([
      'MEM',
    ]);
  });
});

describe('board score sink', () => {
  it('never persists runs played at a non-normal time scale', async () => {
    const store = createMemoryStore(true);
    const { channel, messages } = createCapturingChannel();
    const sink = createBoardScoreSink({
      store,
      channel,
      now: () => new Date(2026, 11, 16, 12, 0, 0),
    });
    const result = await sink.submit(makeScoreEntry(900, '2026-12-16'), {
      timeScale: FAST_TIME_SCALE,
    });
    expect(isNotPersistedResult(result)).toBe(true);
    if (isNotPersistedResult(result)) {
      expect(result.reason).toBe('test-run');
      expect(result.persisted).toBe(false);
    }
    expect(await store.exportAll()).toEqual([]);
    expect(messages).toEqual([]);
  });

  it('persists normal runs, ranks by countTodayAbove and broadcasts the entry', async () => {
    const store = createMemoryStore(true);
    const { channel, messages } = createCapturingChannel();
    const sink = createBoardScoreSink({
      store,
      channel,
      now: () => new Date(2026, 11, 16, 12, 0, 0),
    });

    const first = await sink.submit(makeScoreEntry(500, '2026-12-16'), {
      timeScale: NORMAL_TIME_SCALE,
    });
    expect(isRankToday(first)).toBe(true);
    if (isRankToday(first)) {
      expect(first.rank).toBe(1);
      expect(first.total).toBe(1);
      expect(first.persisted).toBe(true);
    }
    expect(messages).toHaveLength(1);
    const parsed = parseBoardMessage(messages[0]);
    expect(parsed).toEqual({
      type: 'score',
      entry: {
        id: 1,
        initials: 'ABC',
        score: 500,
        dateKey: '2026-12-16',
        ts: new Date(2026, 11, 16, 12, 0, 0).getTime(),
      },
    });

    const second = await sink.submit(makeScoreEntry(900, '2026-12-16'));
    expect(isRankToday(second)).toBe(true);
    if (isRankToday(second)) {
      expect(second.rank).toBe(1);
      expect(second.total).toBe(2);
    }

    const third = await sink.submit(makeScoreEntry(700, '2026-12-16'), {
      timeScale: NORMAL_TIME_SCALE,
    });
    expect(isRankToday(third)).toBe(true);
    if (isRankToday(third)) {
      expect(third.rank).toBe(2);
      expect(third.total).toBe(3);
    }
    expect(messages).toHaveLength(3);
  });
});

describe('board channel protocol', () => {
  it('parses score and reset messages and rejects malformed payloads', () => {
    const scoreMessage: unknown = {
      type: 'score',
      entry: { id: 4, initials: 'SKY', score: 1200, dateKey: '2026-12-16', ts: 1234 },
    };
    expect(parseBoardMessage(scoreMessage)).toEqual(scoreMessage);
    expect(parseBoardMessage({ type: 'reset-today' })).toEqual({ type: 'reset-today' });
    expect(parseBoardMessage(null)).toBeNull();
    expect(parseBoardMessage({ type: 'score', entry: { initials: 'SKY' } })).toBeNull();
    expect(parseBoardMessage({ type: 'other' })).toBeNull();
  });
});
