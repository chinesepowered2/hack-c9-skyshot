import { localDateKey } from '../game/leaderboard';
import type { BoardMessage } from './protocol';
import type { BoardStore, ScoreRecord } from './store';

const TOP_LIMIT = 10;
const DEFAULT_POLL_MS = 5000;

export interface BoardControllerOptions {
  readonly root: HTMLElement;
  readonly store: BoardStore;
  readonly now?: () => Date;
  readonly pollMs?: number;
}

export interface BoardController {
  start(): void;
  stop(): void;
  refresh(): Promise<void>;
  handleMessage(message: BoardMessage): void;
}

function requireElement<T extends Element>(
  root: ParentNode,
  selector: string,
  constructor: new () => T,
): T {
  const element = root.querySelector(selector);
  if (!(element instanceof constructor)) {
    throw new Error(`Missing board element: ${selector}`);
  }
  return element;
}

function formatScore(score: number): string {
  return Math.round(score).toLocaleString('en-US');
}

function renderRows(
  list: HTMLOListElement,
  records: readonly ScoreRecord[],
  highlightLeader: boolean,
  animateId: number | null,
): void {
  const fragment = document.createDocumentFragment();
  if (records.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = highlightLeader ? 'No scores yet today' : 'No scores yet';
    fragment.append(empty);
  } else {
    records.forEach((record, index) => {
      const row = document.createElement('li');
      row.className = 'row';
      if (highlightLeader && index === 0) {
        row.classList.add('leader');
      }
      if (animateId !== null && record.id === animateId) {
        row.classList.add('fresh');
      }
      row.dataset.scoreId = String(record.id);

      const rank = document.createElement('span');
      rank.className = 'rank';
      rank.textContent = String(index + 1);

      const initials = document.createElement('span');
      initials.className = 'initials';
      initials.textContent = record.initials;

      const score = document.createElement('span');
      score.className = 'score';
      score.textContent = formatScore(record.score);

      row.append(rank, initials, score);
      fragment.append(row);
    });
  }
  list.replaceChildren(fragment);
}

export function createBoardController(options: BoardControllerOptions): BoardController {
  const now = options.now ?? ((): Date => new Date());
  const pollMs = options.pollMs ?? DEFAULT_POLL_MS;
  const eventName = requireElement(options.root, '#event-name', HTMLHeadingElement);
  const todayRows = requireElement(options.root, '#today-rows', HTMLOListElement);
  const allTimeRows = requireElement(options.root, '#alltime-rows', HTMLOListElement);

  let freshId: number | null = null;
  let refreshToken = 0;
  let pollTimer: number | null = null;

  async function refresh(): Promise<void> {
    const token = refreshToken + 1;
    refreshToken = token;
    const dateKey = localDateKey(now());
    try {
      const meta = await options.store.getMeta();
      const today = await options.store.topToday(dateKey, TOP_LIMIT);
      const allTime = await options.store.topAllTime(TOP_LIMIT);
      if (token !== refreshToken) {
        return;
      }
      const animateId = freshId;
      freshId = null;
      eventName.textContent = meta.eventName;
      renderRows(todayRows, today, true, animateId);
      renderRows(allTimeRows, allTime, false, animateId);
    } catch {
      return;
    }
  }

  return {
    start() {
      void refresh();
      pollTimer ??= window.setInterval(() => {
        void refresh();
      }, pollMs);
    },
    stop() {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    },
    refresh,
    handleMessage(message) {
      if (message.type === 'score') {
        freshId = message.entry.id;
      } else {
        freshId = null;
      }
      void refresh();
    },
  };
}
