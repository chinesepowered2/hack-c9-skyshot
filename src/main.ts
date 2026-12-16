import './style.css';
import { createBoardScoreSink } from './board/sink';
import { openBoardChannel } from './board/protocol';
import { createLazyBoardStore } from './board/store';
import { createAudioEngine } from './engine/audio';
import type { SkyShotDebug } from './engine/devtools';
import { setReducedMotion } from './engine/motion';
import { attachDebugTools } from './engine/devtools';
import { createCanvasView } from './engine/canvas';
import { attachInput } from './engine/input';
import { GameLoop } from './engine/loop';
import { createRunState, SceneMachine } from './engine/scenes';
import { parseSeedParam, randomSeed } from './engine/seed';
import { NORMAL_TIME_SCALE, parseTimeScale } from './engine/timescale';
import type { ProBenchmarkProvider, ProBucket } from './game/pro';
import { createProBenchmarkProvider } from './game/pro';
import { buildScoreEntry, localDateKey } from './game/leaderboard';
import { summarizeRun } from './game/scoring';
import { createAttractScene } from './scenes/attract';
import { createDrillScene } from './scenes/drill';
import { createInitialsScene } from './scenes/initials';
import { createIntroScene } from './scenes/intro';
import { createResultsScene } from './scenes/results';
import { mountOperatorPanel } from './operator/panel';
import { createSettingsBus, DEFAULT_SETTINGS, settingsFromMeta } from './operator/settings';

const LONG_BLUR_MS = 30_000;
const RECOVERY_THROTTLE_MS = 500;
const VERSION = '0.1.0';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Missing #game canvas');
}
const sceneLabel = document.getElementById('scene-label');
const boardLink = document.getElementById('board-link');
const fullscreenButton = document.getElementById('fullscreen-button');

const view = createCanvasView(canvas);
const audio = createAudioEngine();
const drill = createDrillScene(view.context, { audio });
const proProviders: Readonly<Record<ProBucket, ProBenchmarkProvider>> = {
  americas: createProBenchmarkProvider('americas'),
  gc: createProBenchmarkProvider('gc'),
  c9: createProBenchmarkProvider('c9'),
  c9gc: createProBenchmarkProvider('c9gc'),
};

const fixedSeed = parseSeedParam(window.location.search);
const seedProvider = fixedSeed === null ? randomSeed : (): number => fixedSeed;
const timeScale = parseTimeScale(window.location.search, import.meta.env.DEV);

const boardStore = createLazyBoardStore();
const scoreListeners = new Set<() => void>();
function notifyScoreListeners(): void {
  for (const listener of [...scoreListeners]) {
    listener();
  }
}
const boardChannel = openBoardChannel(() => {
  notifyScoreListeners();
});
const settingsBus = createSettingsBus(DEFAULT_SETTINGS);
settingsBus.subscribe((settings) => {
  audio.setMuted(settings.soundMuted);
  setReducedMotion(settings.reducedMotion);
  document.documentElement.classList.toggle('reduced-motion', settings.reducedMotion);
});
void boardStore
  .getMeta()
  .then((meta) => {
    settingsBus.set(settingsFromMeta(meta));
  })
  .catch(() => undefined);
const scoreSink = createBoardScoreSink({ store: boardStore, channel: boardChannel });
const attract = createAttractScene(view.context, {
  loadTodayTop: async (limit) => {
    const records = await boardStore.topToday(localDateKey(new Date()), limit);
    return records.map((record) => ({ initials: record.initials, score: record.score }));
  },
  subscribeScores: (listener) => {
    scoreListeners.add(listener);
    return () => {
      scoreListeners.delete(listener);
    };
  },
  proProvider: proProviders.americas,
});
const results = createResultsScene(view.context, {
  audio,
  proProviders,
  sink: scoreSink,
  timeScale,
});
const initials = createInitialsScene(view.context, { sink: scoreSink, timeScale });

const machine = new SceneMachine({
  scenes: [
    attract.scene,
    createIntroScene(view.context),
    drill.scene,
    results.scene,
    initials.scene,
  ],
  seedProvider,
  onTransition: (from, to) => {
    if (sceneLabel !== null) {
      sceneLabel.textContent = to;
    }
    if (boardLink instanceof HTMLElement) {
      boardLink.hidden = to !== 'attract';
    }
    if (fullscreenButton instanceof HTMLElement) {
      fullscreenButton.hidden = to !== 'attract';
    }
    if (to === 'results' && from !== 'results') {
      void boardStore
        .getMeta()
        .then((meta) => boardStore.setMeta({ sessionsPlayed: meta.sessionsPlayed + 1 }))
        .catch(() => undefined);
    }
  },
});

machine.resize(view.width(), view.height());
view.onResize((width, height) => {
  machine.resize(width, height);
});
machine.transition('attract');

const loop = new GameLoop({
  hooks: {
    update: (dtSeconds) => {
      machine.update(dtSeconds * timeScale);
    },
    render: (alpha) => {
      machine.render(view.context, alpha);
    },
  },
});

function requestFullscreenSafe(): void {
  if (document.fullscreenElement !== null) {
    return;
  }
  try {
    void document.documentElement.requestFullscreen().catch(() => undefined);
  } catch {
    // Fullscreen is unavailable; the F11 hint still works.
  }
}

if (fullscreenButton instanceof HTMLElement) {
  fullscreenButton.addEventListener('click', requestFullscreenSafe);
}

window.addEventListener('contextmenu', (event) => {
  event.preventDefault();
});
document.addEventListener('selectstart', (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    return;
  }
  event.preventDefault();
});

attachInput({
  target: canvas,
  handlers: {
    pointerDown: (point) => {
      audio.unlock();
      machine.pointerDown(point);
    },
    pointerMove: (point) => {
      machine.pointerMove(point);
    },
    pointerUp: (point) => {
      machine.pointerUp(point);
    },
  },
  rect: () => view.rect(),
});

let lastRecoveryMs = -Infinity;

function recoverToAttract(reason: unknown): void {
  const nowMs = performance.now();
  if (nowMs - lastRecoveryMs < RECOVERY_THROTTLE_MS) {
    return;
  }
  lastRecoveryMs = nowMs;
  console.error('[sky-shot] runtime error, returning to attract', reason);
  try {
    machine.transition('attract');
  } catch (recoveryError) {
    console.error('[sky-shot] recovery failed', recoveryError);
  }
}

window.addEventListener('error', (event) => {
  recoverToAttract(event.error ?? event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  recoverToAttract(event.reason);
});

let awaySinceMs: number | null = null;

function pauseLoop(): void {
  awaySinceMs ??= performance.now();
  loop.stop();
}

function resumeLoop(): void {
  if (document.hidden) {
    return;
  }
  if (awaySinceMs !== null) {
    const awayMs = performance.now() - awaySinceMs;
    awaySinceMs = null;
    if (awayMs > LONG_BLUR_MS) {
      machine.transition('attract');
    }
  }
  if (!loop.isRunning()) {
    loop.start();
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseLoop();
  } else {
    resumeLoop();
  }
});
window.addEventListener('blur', () => {
  pauseLoop();
});
window.addEventListener('focus', () => {
  resumeLoop();
});

const debug: SkyShotDebug = {
  scene: () => machine.current(),
  seed: () => {
    const run = machine.run();
    return run === null ? null : run.seed;
  },
  fps: () => loop.frameStats().fps,
  frameStats: () => loop.frameStats(),
  timeScale: () => timeScale,
  version: VERSION,
  drillPhase: () => drill.flick.phase(),
  flickTarget: () => drill.flick.targetView(),
  flickStats: () => drill.flick.statsSnapshot(),
  reactionPhase: () => drill.reaction.phase(),
  reactionTarget: () => drill.reaction.targetView(),
  reactionStats: () => drill.reaction.statsSnapshot(),
  trackTarget: () => drill.track.targetView(),
  trackStats: () => drill.track.statsSnapshot(),
  inputLatency: () => drill.flick.latencyStats(),
  resultsSummary: () => {
    const viewState = results.debugView();
    return viewState === null ? null : viewState.summary;
  },
  resultsView: () => results.debugView(),
  initialsState: () => initials.debugView(),
  attractScores: () => attract.debugView().topScores,
  debugError: (message) => {
    window.setTimeout(() => {
      throw new Error(message);
    }, 0);
  },
};

if (fixedSeed !== null || import.meta.env.DEV) {
  debug.debugSubmit = async (initialsValue, score) => {
    const run = createRunState(fixedSeed ?? randomSeed());
    run.score = Number.isFinite(score) ? Math.max(0, Math.round(score)) : 0;
    const summary = summarizeRun(run);
    const entry = buildScoreEntry(summary, initialsValue, new Date());
    return scoreSink.submit(entry, { timeScale: NORMAL_TIME_SCALE });
  };
}

attachDebugTools(debug);

mountOperatorPanel({
  store: boardStore,
  channel: boardChannel,
  settings: settingsBus,
  onScoresChanged: notifyScoreListeners,
  onOpen: () => {
    if (machine.current() !== 'attract') {
      machine.transition('attract');
    }
  },
});

function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
    return;
  }
  const swUrl = new URL('sw.js', document.baseURI);
  void navigator.serviceWorker.register(swUrl).catch((error: unknown) => {
    console.warn('[sky-shot] service worker registration failed', error);
  });
}

registerServiceWorker();
loop.start();
