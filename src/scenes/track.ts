import type { AudioEngine } from '../engine/audio';
import { createAudioEngine } from '../engine/audio';
import type { Rng } from '../engine/rng';
import { createRng } from '../engine/rng';
import type { RunState, Scene, SceneMachine } from '../engine/scenes';
import type { FxSystem } from '../game/fx';
import { createFx } from '../game/fx';
import { advanceDrillAfterEnd } from '../game/run-flow';
import type { TrackStatsSnapshot } from '../game/scoring';
import { TRACK_RING_FILL_MS, trackCoverage, trackScore } from '../game/scoring';
import { deriveDrillSeed } from '../game/targets';
import { createTrackAccumulator, resetTrackAccumulator, stepTrack } from '../game/track';
import type { TrackPath } from '../game/track-path';
import { createTrackPath, TRACK_DURATION_MS, TRACK_TARGET_RADIUS } from '../game/track-path';
import { font } from './draw';
import { createSkyBackdrop } from './sky';

const TAU = Math.PI * 2;
const HUD_TOP_PAD = 0.02;
const HUD_SIDE_PAD = 0.05;

export interface TrackTargetView {
  readonly nx: number;
  readonly ny: number;
  readonly r: number;
}

export interface TrackSceneOptions {
  readonly audio?: AudioEngine;
}

export interface TrackScene extends Scene {
  targetView(): TrackTargetView | null;
  statsSnapshot(): TrackStatsSnapshot | null;
}

interface TrackFonts {
  score: string;
  seconds: string;
  label: string;
}

function createFonts(): TrackFonts {
  return {
    score: '',
    seconds: '',
    label: '',
  };
}

export function createTrackScene(context: CanvasRenderingContext2D, options?: TrackSceneOptions): TrackScene {
  const audio = options?.audio ?? createAudioEngine();
  const backdrop = createSkyBackdrop(context);
  const fx: FxSystem = createFx();
  const fonts = createFonts();
  const accumulator = createTrackAccumulator();

  let machineRef: SceneMachine | null = null;
  let runRef: RunState | null = null;
  let active = false;
  let done = false;
  let width = 0;
  let height = 0;
  let minDim = 1;

  let seed = 0;
  let drillIndex = 0;
  let path: TrackPath | null = null;

  let elapsedMs = 0;
  let orbNx = 0.5;
  let orbNy = 0.5;
  let onTargetNow = false;
  let holdVoiceActive = false;
  let contactMs = 0;

  let pointerX = 0;
  let pointerY = 0;
  let pointerKnown = false;
  let pressed = false;

  let baseScore = 0;
  let scoreText = '0';
  let secondsText = '20.0';
  let lastSecondsTenth = -1;
  let coverageText = 'COVER 0%';

  const refreshScoreHud = (): void => {
    scoreText = String(Math.max(0, baseScore + trackScore(accumulator.onTargetMs)));
    coverageText = `COVER ${Math.round(trackCoverage(accumulator.onTargetMs, accumulator.totalHeldMs) * 100)}%`;
  };

  const refreshSecondsHud = (): void => {
    const timeLeft = Math.max(0, TRACK_DURATION_MS - elapsedMs);
    const tenths = Math.ceil(timeLeft / 100);
    if (tenths !== lastSecondsTenth) {
      lastSecondsTenth = tenths;
      secondsText = (tenths / 10).toFixed(1);
    }
  };

  const stopHoldVoice = (): void => {
    if (holdVoiceActive) {
      holdVoiceActive = false;
      audio.stopHold();
    }
  };

  const writeStats = (): void => {
    if (runRef === null) {
      return;
    }
    const stats = runRef.drills.track;
    stats.onTargetMs = accumulator.onTargetMs;
    stats.totalHeldMs = accumulator.totalHeldMs;
    stats.coverage = trackCoverage(accumulator.onTargetMs, accumulator.totalHeldMs);
    runRef.score = Math.max(0, baseScore + trackScore(accumulator.onTargetMs));
  };

  const finish = (): void => {
    if (done) {
      return;
    }
    done = true;
    pressed = false;
    onTargetNow = false;
    stopHoldVoice();
    writeStats();
    audio.drillEnd();
    const machine = machineRef;
    const run = runRef;
    if (machine === null) {
      return;
    }
    if (run !== null) {
      const next = advanceDrillAfterEnd(run, elapsedMs);
      machine.transition(next);
      return;
    }
    machine.transition('results');
  };

  const scene: TrackScene = {
    id: 'drill',

    enter(machine) {
      machineRef = machine;
      runRef = machine.run();
      active = true;
      done = false;
      context.canvas.classList.add('cursor-hidden');
      elapsedMs = 0;
      orbNx = 0.5;
      orbNy = 0.5;
      onTargetNow = false;
      holdVoiceActive = false;
      contactMs = 0;
      pointerX = 0;
      pointerY = 0;
      pointerKnown = false;
      pressed = false;
      resetTrackAccumulator(accumulator);
      if (runRef !== null) {
        seed = runRef.seed;
        drillIndex = runRef.drillIndex;
        baseScore = runRef.score;
        const stats = runRef.drills.track;
        stats.hits = 0;
        stats.misses = 0;
        stats.totalHitTimeMs = 0;
        stats.bestStreak = 0;
        stats.onTargetMs = 0;
        stats.totalHeldMs = 0;
        stats.coverage = 0;
      } else {
        seed = 0;
        drillIndex = 0;
        baseScore = 0;
      }
      const rng: Rng = createRng(deriveDrillSeed(seed, drillIndex));
      path = createTrackPath(rng);
      const start = path.current();
      orbNx = start.nx;
      orbNy = start.ny;
      fx.clear();
      refreshScoreHud();
      lastSecondsTenth = -1;
      refreshSecondsHud();
    },

    exit() {
      stopHoldVoice();
      active = false;
      done = false;
      context.canvas.classList.remove('cursor-hidden');
      machineRef = null;
      runRef = null;
      path = null;
      elapsedMs = 0;
      orbNx = 0.5;
      orbNy = 0.5;
      onTargetNow = false;
      contactMs = 0;
      pointerX = 0;
      pointerY = 0;
      pointerKnown = false;
      pressed = false;
      resetTrackAccumulator(accumulator);
      baseScore = 0;
      fx.clear();
      audio.stopAll();
    },

    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      minDim = Math.max(1, Math.min(width, height));
      backdrop.resize(width, height);
      fonts.score = font(800, height * 0.072);
      fonts.seconds = font(800, height * 0.052);
      fonts.label = font(700, height * 0.032);
    },

    update(dtSeconds) {
      if (!active || done) {
        return;
      }
      const dtMs = Math.max(0, dtSeconds * 1000);
      fx.update(dtSeconds);
      elapsedMs += dtMs;
      if (elapsedMs >= TRACK_DURATION_MS) {
        elapsedMs = TRACK_DURATION_MS;
        finish();
        return;
      }
      if (path !== null) {
        const point = path.update(dtSeconds, elapsedMs);
        orbNx = point.nx;
        orbNy = point.ny;
      }
      const orbX = orbNx * width;
      const orbY = orbNy * height;
      const orbRadiusPx = TRACK_TARGET_RADIUS * minDim;
      onTargetNow = stepTrack(
        accumulator,
        orbX,
        orbY,
        orbRadiusPx,
        pointerX,
        pointerY,
        pointerKnown,
        pressed,
        dtMs,
      );
      if (onTargetNow) {
        contactMs += dtMs;
        if (!holdVoiceActive) {
          holdVoiceActive = true;
          audio.startHold();
        }
      } else {
        contactMs = 0;
        stopHoldVoice();
      }
      writeStats();
      refreshScoreHud();
      refreshSecondsHud();
    },

    render() {
      if (!active) {
        return;
      }
      const ctx = context;
      backdrop.paint(ctx);
      fx.render(ctx);

      const orbX = orbNx * width;
      const orbY = orbNy * height;
      const orbRadius = TRACK_TARGET_RADIUS * minDim;
      const fillT = Math.min(1, contactMs / TRACK_RING_FILL_MS);
      const glow = onTargetNow ? 0.35 + 0.65 * fillT : 0.12;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = onTargetNow ? '#38bdf8' : '#1e3a5f';
      ctx.globalAlpha = glow * 0.55;
      ctx.beginPath();
      ctx.arc(orbX, orbY, orbRadius * 1.9, 0, TAU);
      ctx.fill();
      ctx.fillStyle = onTargetNow ? '#7dd3fc' : '#334155';
      ctx.globalAlpha = glow * 0.85;
      ctx.beginPath();
      ctx.arc(orbX, orbY, orbRadius * 1.3, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = onTargetNow ? '#ffffff' : '#cbd5e1';
      ctx.globalAlpha = onTargetNow ? 1 : 0.72;
      ctx.beginPath();
      ctx.arc(orbX, orbY, orbRadius * 0.78, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.strokeStyle = 'rgba(4, 18, 43, 0.6)';
      ctx.lineWidth = Math.max(6, orbRadius * 0.24);
      ctx.beginPath();
      ctx.arc(orbX, orbY, orbRadius, 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = onTargetNow ? '#fef3c7' : '#64748b';
      ctx.lineWidth = Math.max(4, orbRadius * 0.14);
      ctx.beginPath();
      ctx.arc(orbX, orbY, orbRadius, -Math.PI / 2, -Math.PI / 2 + TAU * fillT);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.lineWidth = Math.max(2, orbRadius * 0.06);
      ctx.beginPath();
      ctx.arc(orbX, orbY, orbRadius * 1.02, 0, TAU);
      ctx.stroke();

      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.arc(orbX, orbY, orbRadius * 0.26, 0, TAU);
      ctx.fill();
      ctx.restore();

      if (pointerKnown) {
        const pointerSize = Math.max(8, minDim * 0.016);
        ctx.save();
        ctx.strokeStyle = pressed ? '#fde68a' : 'rgba(224, 242, 254, 0.85)';
        ctx.lineWidth = Math.max(2, pointerSize * 0.18);
        ctx.beginPath();
        ctx.arc(pointerX, pointerY, pointerSize, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(pointerX, pointerY, pointerSize * 0.22, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      const barX = width * HUD_SIDE_PAD;
      const barW = width - barX * 2;
      const barY = height * HUD_TOP_PAD;
      const barH = Math.max(6, height * 0.012);
      const ratio = Math.max(0, 1 - elapsedMs / TRACK_DURATION_MS);
      ctx.save();
      ctx.fillStyle = 'rgba(4, 18, 43, 0.55)';
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, barH, barH / 2);
      ctx.fill();
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.roundRect(barX, barY, Math.max(0, barW * ratio), barH, barH / 2);
      ctx.fill();

      ctx.textBaseline = 'top';
      ctx.font = fonts.score;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(scoreText, barX, barY + barH + height * 0.016);

      ctx.font = fonts.seconds;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(secondsText, barX + barW, barY + barH + height * 0.012);

      ctx.font = fonts.label;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#bae6fd';
      ctx.fillText(coverageText, barX, barY + barH + height * 0.12);
      ctx.restore();
    },

    pointerDown(point) {
      if (!active || done) {
        return;
      }
      pointerX = point.x;
      pointerY = point.y;
      pointerKnown = true;
      pressed = true;
    },

    pointerMove(point) {
      if (!active || done) {
        return;
      }
      pointerX = point.x;
      pointerY = point.y;
      pointerKnown = true;
    },

    pointerUp(point) {
      if (!active || done) {
        return;
      }
      pointerX = point.x;
      pointerY = point.y;
      pointerKnown = true;
      pressed = false;
      stopHoldVoice();
    },

    targetView() {
      if (!active || done) {
        return null;
      }
      return {
        nx: orbNx,
        ny: orbNy,
        r: TRACK_TARGET_RADIUS,
      };
    },

    statsSnapshot() {
      if (!active) {
        return null;
      }
      return {
        onTargetMs: accumulator.onTargetMs,
        totalHeldMs: accumulator.totalHeldMs,
        coverage: trackCoverage(accumulator.onTargetMs, accumulator.totalHeldMs),
        score: Math.max(0, baseScore + trackScore(accumulator.onTargetMs)),
        onTarget: onTargetNow,
        elapsedMs,
        timeLeftMs: Math.max(0, TRACK_DURATION_MS - elapsedMs),
      };
    },
  };

  return scene;
}
