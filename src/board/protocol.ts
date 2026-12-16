export const BOARD_CHANNEL_NAME = 'skyshot-board';

export interface BoardScore {
  readonly id: number;
  readonly initials: string;
  readonly score: number;
  readonly dateKey: string;
  readonly ts: number;
}

export type BoardMessage =
  | { readonly type: 'score'; readonly entry: BoardScore }
  | { readonly type: 'reset-today' }
  | { readonly type: 'scores-changed' }
  | { readonly type: 'event-name'; readonly name: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isBoardScore(value: unknown): value is BoardScore {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'number' &&
    Number.isFinite(value.id) &&
    typeof value.initials === 'string' &&
    typeof value.score === 'number' &&
    Number.isFinite(value.score) &&
    typeof value.dateKey === 'string' &&
    typeof value.ts === 'number' &&
    Number.isFinite(value.ts)
  );
}

export function parseBoardMessage(data: unknown): BoardMessage | null {
  if (!isRecord(data)) {
    return null;
  }
  if (data.type === 'reset-today') {
    return { type: 'reset-today' };
  }
  if (data.type === 'scores-changed') {
    return { type: 'scores-changed' };
  }
  if (data.type === 'event-name' && typeof data.name === 'string') {
    return { type: 'event-name', name: data.name };
  }
  if (data.type === 'score' && isBoardScore(data.entry)) {
    return {
      type: 'score',
      entry: {
        id: data.entry.id,
        initials: data.entry.initials,
        score: data.entry.score,
        dateKey: data.entry.dateKey,
        ts: data.entry.ts,
      },
    };
  }
  return null;
}

export interface BoardChannel {
  readonly supported: boolean;
  post(message: BoardMessage): void;
  close(): void;
}

const UNSUPPORTED_CHANNEL: BoardChannel = {
  supported: false,
  post() {
    return undefined;
  },
  close() {
    return undefined;
  },
};

export function openBoardChannel(onMessage: (message: BoardMessage) => void): BoardChannel {
  if (typeof BroadcastChannel === 'undefined') {
    return UNSUPPORTED_CHANNEL;
  }
  let channel: BroadcastChannel;
  try {
    channel = new BroadcastChannel(BOARD_CHANNEL_NAME);
  } catch {
    return UNSUPPORTED_CHANNEL;
  }
  channel.onmessage = (event: MessageEvent<unknown>) => {
    const message = parseBoardMessage(event.data);
    if (message !== null) {
      onMessage(message);
    }
  };
  return {
    supported: true,
    post(message) {
      try {
        channel.postMessage(message);
      } catch {
        return undefined;
      }
      return undefined;
    },
    close() {
      try {
        channel.close();
      } catch {
        return undefined;
      }
    },
  };
}
