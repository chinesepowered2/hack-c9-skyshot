import type { ScoreEntry } from '../game/leaderboard';
import type { RankTitle } from '../game/ranks';

export const BOARD_DB_NAME = 'skyshot';
export const BOARD_DB_VERSION = 1;
export const SCORES_STORE_NAME = 'scores';
export const META_STORE_NAME = 'meta';
export const DEFAULT_EVENT_NAME = 'Sky Shot';

export interface ScoreRecord {
  readonly id: number;
  readonly initials: string;
  readonly score: number;
  readonly rankTitle: RankTitle;
  readonly dateKey: string;
  readonly ts: number;
  readonly stats: ScoreEntry['drillStats'];
}

export type NewScoreRecord = Omit<ScoreRecord, 'id'>;

export interface BoardMeta {
  readonly eventName: string;
  readonly pinHash: string | null;
  readonly pinSalt: string | null;
  readonly soundMuted: boolean;
  readonly reducedMotion: boolean;
  readonly sessionsPlayed: number;
}

export interface BoardStore {
  readonly persists: boolean;
  addScore(entry: NewScoreRecord): Promise<ScoreRecord>;
  topToday(dateKey: string, limit: number): Promise<readonly ScoreRecord[]>;
  topAllTime(limit: number): Promise<readonly ScoreRecord[]>;
  countTodayAbove(score: number, dateKey: string): Promise<number>;
  countToday(dateKey: string): Promise<number>;
  removeScore(id: number): Promise<void>;
  clearToday(dateKey: string): Promise<void>;
  exportAll(): Promise<readonly ScoreRecord[]>;
  getMeta(): Promise<BoardMeta>;
  setMeta(patch: Partial<BoardMeta>): Promise<void>;
}

interface MetaRecord {
  readonly key: string;
  readonly value: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isScoreRecord(value: unknown): value is ScoreRecord {
  if (!isRecord(value)) {
    return false;
  }
  if (
    typeof value.id !== 'number' ||
    typeof value.initials !== 'string' ||
    typeof value.score !== 'number' ||
    typeof value.rankTitle !== 'string' ||
    typeof value.dateKey !== 'string' ||
    typeof value.ts !== 'number' ||
    !isRecord(value.stats)
  ) {
    return false;
  }
  return (
    typeof value.stats.flickHits === 'number' &&
    typeof value.stats.reactionHits === 'number' &&
    typeof value.stats.trackCoveragePct === 'number'
  );
}

function isMetaRecord(value: unknown): value is MetaRecord {
  return isRecord(value) && typeof value.key === 'string' && typeof value.value === 'string';
}

function compareScores(a: ScoreRecord, b: ScoreRecord): number {
  if (a.score !== b.score) {
    return b.score - a.score;
  }
  if (a.ts !== b.ts) {
    return a.ts - b.ts;
  }
  return a.id - b.id;
}

function sortedTop(records: readonly ScoreRecord[], limit: number): readonly ScoreRecord[] {
  const safeLimit = Math.max(0, Math.floor(limit));
  return [...records].sort(compareScores).slice(0, safeLimit);
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB request failed'));
    };
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => {
      resolve();
    };
    transaction.onerror = () => {
      reject(transaction.error ?? new Error('IndexedDB transaction failed'));
    };
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
    };
  });
}

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(BOARD_DB_NAME, BOARD_DB_VERSION);
    } catch (error) {
      reject(error instanceof Error ? error : new Error('IndexedDB open failed'));
      return;
    }
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(SCORES_STORE_NAME)) {
        const scores = database.createObjectStore(SCORES_STORE_NAME, {
          keyPath: 'id',
          autoIncrement: true,
        });
        scores.createIndex('dateKey', 'dateKey', { unique: false });
        scores.createIndex('score', 'score', { unique: false });
      }
      if (!database.objectStoreNames.contains(META_STORE_NAME)) {
        database.createObjectStore(META_STORE_NAME, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB open failed'));
    };
    request.onblocked = () => {
      reject(new Error('IndexedDB open blocked'));
    };
  });
}

function createIndexedDbStore(database: IDBDatabase): BoardStore {
  async function readAll(): Promise<readonly ScoreRecord[]> {
    const transaction = database.transaction(SCORES_STORE_NAME, 'readonly');
    const request = transaction.objectStore(SCORES_STORE_NAME).getAll();
    const raw: unknown = await requestToPromise(request);
    await transactionDone(transaction);
    const items: readonly unknown[] = Array.isArray(raw) ? raw : [];
    const records: ScoreRecord[] = [];
    for (const item of items) {
      if (isScoreRecord(item)) {
        records.push(item);
      }
    }
    return records;
  }

  async function readMeta(): Promise<BoardMeta> {
    const transaction = database.transaction(META_STORE_NAME, 'readonly');
    const request = transaction.objectStore(META_STORE_NAME).getAll();
    const raw: unknown = await requestToPromise(request);
    await transactionDone(transaction);
    const items: readonly unknown[] = Array.isArray(raw) ? raw : [];
    let eventName = DEFAULT_EVENT_NAME;
    let pinHash: string | null = null;
    let pinSalt: string | null = null;
    let soundMuted = false;
    let reducedMotion = false;
    let sessionsPlayed = 0;
    for (const item of items) {
      if (!isMetaRecord(item)) {
        continue;
      }
      if (item.key === 'eventName') {
        eventName = item.value;
      } else if (item.key === 'pinHash') {
        pinHash = item.value;
      } else if (item.key === 'pinSalt') {
        pinSalt = item.value;
      } else if (item.key === 'soundMuted') {
        soundMuted = item.value === '1';
      } else if (item.key === 'reducedMotion') {
        reducedMotion = item.value === '1';
      } else if (item.key === 'sessionsPlayed') {
        const parsed = Number.parseInt(item.value, 10);
        sessionsPlayed = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      }
    }
    return { eventName, pinHash, pinSalt, soundMuted, reducedMotion, sessionsPlayed };
  }

  return {
    persists: true,
    async addScore(entry) {
      const transaction = database.transaction(SCORES_STORE_NAME, 'readwrite');
      const request = transaction.objectStore(SCORES_STORE_NAME).add(entry);
      const key = await requestToPromise<IDBValidKey>(request);
      await transactionDone(transaction);
      if (typeof key !== 'number') {
        throw new Error('Unexpected score key');
      }
      return { ...entry, id: key };
    },
    async topToday(dateKey, limit) {
      const records = await readAll();
      return sortedTop(
        records.filter((record) => record.dateKey === dateKey),
        limit,
      );
    },
    async topAllTime(limit) {
      const records = await readAll();
      return sortedTop(records, limit);
    },
    async countTodayAbove(score, dateKey) {
      const records = await readAll();
      return records.filter((record) => record.dateKey === dateKey && record.score > score).length;
    },
    async countToday(dateKey) {
      const records = await readAll();
      return records.filter((record) => record.dateKey === dateKey).length;
    },
    async removeScore(id) {
      const transaction = database.transaction(SCORES_STORE_NAME, 'readwrite');
      transaction.objectStore(SCORES_STORE_NAME).delete(id);
      await transactionDone(transaction);
    },
    async clearToday(dateKey) {
      const transaction = database.transaction(SCORES_STORE_NAME, 'readwrite');
      const index = transaction.objectStore(SCORES_STORE_NAME).index('dateKey');
      const request = index.openCursor(IDBKeyRange.only(dateKey));
      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor !== null) {
          cursor.delete();
          cursor.continue();
        }
      };
      await transactionDone(transaction);
    },
    async exportAll() {
      const records = await readAll();
      return [...records].sort((a, b) => a.ts - b.ts || a.id - b.id);
    },
    getMeta() {
      return readMeta();
    },
    async setMeta(patch) {
      const transaction = database.transaction(META_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(META_STORE_NAME);
      if (patch.eventName !== undefined) {
        store.put({ key: 'eventName', value: patch.eventName });
      }
      if (patch.pinHash !== undefined) {
        if (patch.pinHash === null) {
          store.delete('pinHash');
        } else {
          store.put({ key: 'pinHash', value: patch.pinHash });
        }
      }
      if (patch.pinSalt !== undefined) {
        if (patch.pinSalt === null) {
          store.delete('pinSalt');
        } else {
          store.put({ key: 'pinSalt', value: patch.pinSalt });
        }
      }
      if (patch.soundMuted !== undefined) {
        store.put({ key: 'soundMuted', value: patch.soundMuted ? '1' : '0' });
      }
      if (patch.reducedMotion !== undefined) {
        store.put({ key: 'reducedMotion', value: patch.reducedMotion ? '1' : '0' });
      }
      if (patch.sessionsPlayed !== undefined) {
        const safeSessions = Math.max(0, Math.floor(patch.sessionsPlayed));
        store.put({ key: 'sessionsPlayed', value: String(safeSessions) });
      }
      await transactionDone(transaction);
    },
  };
}

export function createMemoryStore(persists = false): BoardStore {
  let nextId = 1;
  const scores: ScoreRecord[] = [];
  let meta: BoardMeta = {
    eventName: DEFAULT_EVENT_NAME,
    pinHash: null,
    pinSalt: null,
    soundMuted: false,
    reducedMotion: false,
    sessionsPlayed: 0,
  };

  return {
    persists,
    addScore(entry) {
      const record: ScoreRecord = { ...entry, id: nextId };
      nextId += 1;
      scores.push(record);
      return Promise.resolve(record);
    },
    topToday(dateKey, limit) {
      return Promise.resolve(
        sortedTop(
          scores.filter((record) => record.dateKey === dateKey),
          limit,
        ),
      );
    },
    topAllTime(limit) {
      return Promise.resolve(sortedTop(scores, limit));
    },
    countTodayAbove(score, dateKey) {
      return Promise.resolve(
        scores.filter((record) => record.dateKey === dateKey && record.score > score).length,
      );
    },
    countToday(dateKey) {
      return Promise.resolve(scores.filter((record) => record.dateKey === dateKey).length);
    },
    removeScore(id) {
      const index = scores.findIndex((record) => record.id === id);
      if (index >= 0) {
        scores.splice(index, 1);
      }
      return Promise.resolve();
    },
    clearToday(dateKey) {
      for (let index = scores.length - 1; index >= 0; index -= 1) {
        const record = scores[index];
        if (record?.dateKey === dateKey) {
          scores.splice(index, 1);
        }
      }
      return Promise.resolve();
    },
    exportAll() {
      return Promise.resolve([...scores].sort((a, b) => a.ts - b.ts || a.id - b.id));
    },
    getMeta() {
      return Promise.resolve({ ...meta });
    },
    setMeta(patch) {
      meta = {
        eventName: patch.eventName ?? meta.eventName,
        pinHash: patch.pinHash === undefined ? meta.pinHash : patch.pinHash,
        pinSalt: patch.pinSalt === undefined ? meta.pinSalt : patch.pinSalt,
        soundMuted: patch.soundMuted ?? meta.soundMuted,
        reducedMotion: patch.reducedMotion ?? meta.reducedMotion,
        sessionsPlayed:
          patch.sessionsPlayed === undefined
            ? meta.sessionsPlayed
            : Math.max(0, Math.floor(patch.sessionsPlayed)),
      };
      return Promise.resolve();
    },
  };
}

export function wrapWithMemoryFallback(primary: BoardStore): BoardStore {
  let active: BoardStore = primary;
  let persisted = primary.persists;
  let switched = false;

  async function switchToMemory(): Promise<BoardStore> {
    if (switched) {
      return active;
    }
    switched = true;
    const memory = createMemoryStore(false);
    try {
      const existing = await primary.exportAll();
      for (const record of existing) {
        await memory.addScore({
          initials: record.initials,
          score: record.score,
          rankTitle: record.rankTitle,
          dateKey: record.dateKey,
          ts: record.ts,
          stats: record.stats,
        });
      }
      const existingMeta = await primary.getMeta();
      await memory.setMeta(existingMeta);
    } catch {
      // The primary store is unusable; keep the memory store as the active store.
    }
    active = memory;
    persisted = false;
    return active;
  }

  async function run<T>(operation: (store: BoardStore) => Promise<T>): Promise<T> {
    try {
      return await operation(active);
    } catch {
      const fallback = await switchToMemory();
      return operation(fallback);
    }
  }

  return {
    get persists() {
      return persisted;
    },
    addScore: (entry) => run((store) => store.addScore(entry)),
    topToday: (dateKey, limit) => run((store) => store.topToday(dateKey, limit)),
    topAllTime: (limit) => run((store) => store.topAllTime(limit)),
    countTodayAbove: (score, dateKey) => run((store) => store.countTodayAbove(score, dateKey)),
    countToday: (dateKey) => run((store) => store.countToday(dateKey)),
    removeScore: (id) => run((store) => store.removeScore(id)),
    clearToday: (dateKey) => run((store) => store.clearToday(dateKey)),
    exportAll: () => run((store) => store.exportAll()),
    getMeta: () => run((store) => store.getMeta()),
    setMeta: (patch) => run((store) => store.setMeta(patch)),
  };
}

export async function openBoardStore(factory?: IDBFactory | null): Promise<BoardStore> {
  const resolvedFactory =
    factory === undefined ? (typeof indexedDB === 'undefined' ? null : indexedDB) : factory;
  if (resolvedFactory === null) {
    return createMemoryStore(false);
  }
  try {
    const database = await openDatabase(resolvedFactory);
    return wrapWithMemoryFallback(createIndexedDbStore(database));
  } catch {
    return createMemoryStore(false);
  }
}

export function createLazyBoardStore(): BoardStore {
  const ready = openBoardStore();
  let resolved: BoardStore | null = null;
  void ready.then((store) => {
    resolved = store;
  });
  const run = async <T>(operation: (store: BoardStore) => Promise<T>): Promise<T> =>
    operation(await ready);
  return {
    get persists() {
      return resolved === null ? true : resolved.persists;
    },
    addScore: (entry) => run((store) => store.addScore(entry)),
    topToday: (dateKey, limit) => run((store) => store.topToday(dateKey, limit)),
    topAllTime: (limit) => run((store) => store.topAllTime(limit)),
    countTodayAbove: (score, dateKey) => run((store) => store.countTodayAbove(score, dateKey)),
    countToday: (dateKey) => run((store) => store.countToday(dateKey)),
    removeScore: (id) => run((store) => store.removeScore(id)),
    clearToday: (dateKey) => run((store) => store.clearToday(dateKey)),
    exportAll: () => run((store) => store.exportAll()),
    getMeta: () => run((store) => store.getMeta()),
    setMeta: (patch) => run((store) => store.setMeta(patch)),
  };
}
