import './style.css';
import { createAudioEngine } from './engine/audio';
import { attachDebugTools } from './engine/devtools';
import { createCanvasView } from './engine/canvas';
import { attachInput } from './engine/input';
import { GameLoop } from './engine/loop';
import { SceneMachine } from './engine/scenes';
import { parseSeedParam, randomSeed } from './engine/seed';
import { parseTimeScale } from './engine/timescale';
import { createPlaceholderProBenchmarkProvider } from './game/pro';
import { createNoopScoreSink } from './game/leaderboard';
import { createAttractScene } from './scenes/attract';
import { createDrillScene } from './scenes/drill';
import { createInitialsScene } from './scenes/initials';
import { createIntroScene } from './scenes/intro';
import { createResultsScene } from './scenes/results';

const LONG_BLUR_MS = 30_000;
const RECOVERY_THROTTLE_MS = 500;
const VERSION = '0.1.0';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Missing #game canvas');
}
const sceneLabel = document.getElementById('scene-label');

const view = createCanvasView(canvas);
const audio = createAudioEngine();
const drill = createDrillScene(view.context, { audio });
const proProvider = createPlaceholderProBenchmarkProvider();
const scoreSink = createNoopScoreSink();
const results = createResultsScene(view.context, { audio, proProvider });
const initials = createInitialsScene(view.context, { sink: scoreSink });

const fixedSeed = parseSeedParam(window.location.search);
const seedProvider = fixedSeed === null ? randomSeed : (): number => fixedSeed;
const timeScale = parseTimeScale(window.location.search, import.meta.env.DEV);

const machine = new SceneMachine({
  scenes: [
    createAttractScene(view.context),
    createIntroScene(view.context),
    drill.scene,
    results.scene,
    initials.scene,
  ],
  seedProvider,
  onTransition: (_from, to) => {
    if (sceneLabel !== null) {
      sceneLabel.textContent = to;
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

attachDebugTools({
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
    const view = results.debugView();
    return view === null ? null : view.summary;
  },
  resultsView: () => results.debugView(),
  initialsState: () => initials.debugView(),
});

loop.start();
