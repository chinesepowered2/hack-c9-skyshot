import { createAudioEngine } from '../engine/audio';
import type { AudioEngine } from '../engine/audio';
import { LatencyTracker } from '../engine/latency';
import type { LatencyStats } from '../engine/latency';
import { createRng } from '../engine/rng';
import type { Rng } from '../engine/rng';
import { DRILL_ORDER } from '../engine/scenes';
import type { RunState, Scene, SceneMachine } from '../engine/scenes';
import { createFx } from '../game/fx';
import type { FxSystem } from '../game/fx';
import {
  accuracyPercent,
  applyMissPenalty,
  averageHitTimeMs,
  isStreakMilestone,
  scoreHit
} from '../game/scoring';
import type { FlickStatsSnapshot } from '../game/scoring';
import { createTargetSpawner, deriveDrillSeed } from '../game/targets';
import type { FlickTarget, TargetSpawner } from '../game/targets';
import { font } from './draw';
import { createSkyBackdrop } from './sky';

export const FLICK_DURATION_MS = 20_000;
export const FLICK_FREEZE_MS = 300;
export const FLICK_SUMMARY_MS = 2_200;

const TAU = Math.PI * 2;
const FX_SEED_XOR = 0x5bd1e995;
const HIT_FLASH_MS = 200;
const MILESTONE_FLASH_MS = 420;
const TARGET_SPAWN_ANIM_MS = 110;
const HUD_TOP_PAD = 0.02;
const HUD_SIDE_PAD = 0.05;

export type FlickPhase = 'playing' | 'freeze' | 'summary';

export interface FlickSceneOptions {
  readonly audio?: AudioEngine;
  readonly now?: () => number;
}

export interface FlickScene extends Scene {
  phase(): string | null;
  targetView(): FlickTarget | null;
  statsSnapshot(): FlickStatsSnapshot | null;
  latencyStats(): LatencyStats | null;
}

interface FlickFonts {
  score: string;
  seconds: string;
  streak: string;
  freezeTitle: string;
  summaryTitle: string;
  summaryLabel: string;
  summaryValue: string;
}

function defaultNow(): number {
  return performance.now();
}

function createFonts(): FlickFonts {
  return {
    score: '',
    seconds: '',
    streak: '',
    freezeTitle: '',
    summaryTitle: '',
    summaryLabel: '',
    summaryValue: '',
  };
}

function drawTarget(context: CanvasRenderingContext2D, x: number, y: number, radius: number, ageMs: number): void {
  const spawnT = Math.min(1, Math.max(0, ageMs / TARGET_SPAWN_ANIM_MS));
  const pop = 1 - (1 - spawnT) * (1 - spawnT);
  const pulse = 1 + 0.035 * Math.sin(ageMs * 0.012);
  const r = radius * (0.72 + 0.28 * pop) * pulse;
  context.save();
  context.globalCompositeOperation = 'lighter';
  context.globalAlpha = 0.3;
  context.fillStyle = '#38bdf8';
  context.beginPath();
  context.arc(x, y, r * 1.65, 0, TAU);
  context.fill();
  context.globalAlpha = 0.55;
  context.fillStyle = '#7dd3fc';
  context.beginPath();
  context.arc(x, y, r * 1.22, 0, TAU);
  context.fill();
  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = 1;
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.arc(x, y, r * 0.82, 0, TAU);
  context.fill();
  context.strokeStyle = '#e0f2fe';
  context.lineWidth = Math.max(2, r * 0.14);
  context.beginPath();
  context.arc(x, y, r * 0.98, 0, TAU);
  context.stroke();
  context.fillStyle = '#0ea5e9';
  context.beginPath();
  context.arc(x, y, r * 0.3, 0, TAU);
  context.fill();
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.arc(x - r * 0.28, y - r * 0.3, r * 0.14, 0, TAU);
  context.fill();
  context.restore();
}

function drawHud(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  fonts: FlickFonts,
  scoreText: string,
  streakText: string,
  secondsText: string,
  streak: number,
  timeFraction: number,
  streakFlash: number,
): void {
  const barX = width * HUD_SIDE_PAD;
  const barY = height * HUD_TOP_PAD;
  const barWidth = width * (1 - HUD_SIDE_PAD * 2);
  const barHeight = Math.max(6, height * 0.014);
  const barRadius = barHeight / 2;

  context.save();
  context.fillStyle = 'rgba(4, 18, 43, 0.55)';
  context.beginPath();
  context.roundRect(barX, barY, barWidth, barHeight, barRadius);
  context.fill();
  const fillWidth = barWidth * Math.max(0, Math.min(1, timeFraction));
  if (fillWidth > 0) {
    context.fillStyle = timeFraction <= 0.25 ? '#fde68a' : '#7dd3fc';
    if (fillWidth > barHeight) {
      context.beginPath();
      context.roundRect(barX, barY, fillWidth, barHeight, barRadius);
      context.fill();
    } else {
      context.fillRect(barX, barY, fillWidth, barHeight);
    }
  }

  context.textBaseline = 'middle';
  context.lineJoin = 'round';

  context.font = fonts.seconds;
  context.textAlign = 'left';
  const secondsX = width * HUD_SIDE_PAD;
  const secondsY = height * 0.1;
  context.lineWidth = Math.max(2, height * 0.008);
  context.strokeStyle = 'rgba(4, 18, 43, 0.65)';
  context.strokeText(secondsText, secondsX, secondsY);
  context.fillStyle = '#ffffff';
  context.fillText(secondsText, secondsX, secondsY);

  context.font = fonts.score;
  context.textAlign = 'center';
  const scoreY = height * 0.094;
  context.lineWidth = Math.max(2, height * 0.01);
  context.strokeStyle = 'rgba(4, 18, 43, 0.65)';
  context.strokeText(scoreText, width / 2, scoreY);
  context.fillStyle = '#ffffff';
  context.shadowColor = 'rgba(125, 211, 252, 0.65)';
  context.shadowBlur = height * 0.016;
  context.fillText(scoreText, width / 2, scoreY);
  context.shadowBlur = 0;

  const pop = 1 + 0.22 * Math.min(1, Math.max(0, streakFlash));
  context.save();
  context.translate(width / 2, height * 0.155);
  context.scale(pop, pop);
  context.font = fonts.streak;
  context.textAlign = 'center';
  context.lineWidth = Math.max(2, height * 0.007);
  context.strokeStyle = 'rgba(4, 18, 43, 0.65)';
  context.strokeText(streakText, 0, 0);
  context.fillStyle = streak >= 5 ? '#fde68a' : 'rgba(230, 242, 255, 0.9)';
  context.fillText(streakText, 0, 0);
  context.restore();
  context.restore();
}

function drawSummaryRow(
  context: CanvasRenderingContext2D,
  fonts: FlickFonts,
  label: string,
  value: string,
  leftX: number,
  rightX: number,
  y: number,
  height: number,
): void {
  context.textBaseline = 'middle';
  context.font = fonts.summaryLabel;
  context.textAlign = 'left';
  context.fillStyle = 'rgba(230, 242, 255, 0.82)';
  context.fillText(label, leftX, y);
  context.font = fonts.summaryValue;
  context.textAlign = 'right';
  context.fillStyle = '#ffffff';
  context.fillText(value, rightX, y);
  context.strokeStyle = 'rgba(207, 230, 255, 0.18)';
  context.lineWidth = Math.max(1, height * 0.0015);
  context.beginPath();
  context.moveTo(leftX, y + height * 0.034);
  context.lineTo(rightX, y + height * 0.034);
  context.stroke();
}

function drawSummary(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  fonts: FlickFonts,
  hitsText: string,
  accuracyText: string,
  bestText: string,
  avgText: string,
): void {
  context.save();
  context.fillStyle = 'rgba(4, 18, 43, 0.45)';
  context.fillRect(0, 0, width, height);
  const cardWidth = Math.min(width * 0.68, height * 1.12);
  const cardHeight = height * 0.64;
  const x = (width - cardWidth) / 2;
  const y = (height - cardHeight) / 2;
  const radius = height * 0.035;
  context.fillStyle = 'rgba(4, 18, 43, 0.9)';
  context.strokeStyle = 'rgba(207, 230, 255, 0.55)';
  context.lineWidth = Math.max(2, height * 0.004);
  context.beginPath();
  context.roundRect(x, y, cardWidth, cardHeight, radius);
  context.fill();
  context.stroke();

  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = fonts.summaryTitle;
  context.fillStyle = '#ffffff';
  context.shadowColor = 'rgba(125, 211, 252, 0.7)';
  context.shadowBlur = height * 0.02;
  context.fillText('FLICK COMPLETE', width / 2, y + cardHeight * 0.14);
  context.shadowBlur = 0;

  const leftX = x + cardWidth * 0.12;
  const rightX = x + cardWidth * 0.88;
  drawSummaryRow(context, fonts, 'Hits', hitsText, leftX, rightX, y + cardHeight * 0.32, height);
  drawSummaryRow(context, fonts, 'Accuracy', accuracyText, leftX, rightX, y + cardHeight * 0.47, height);
  drawSummaryRow(context, fonts, 'Best streak', bestText, leftX, rightX, y + cardHeight * 0.62, height);
  drawSummaryRow(context, fonts, 'Avg hit time', avgText, leftX, rightX, y + cardHeight * 0.77, height);
  context.restore();
}

function drawCrosshair(context: CanvasRenderingContext2D, x: number, y: number, minDim: number): void {
  const size = Math.max(10, minDim * 0.018);
  context.save();
  context.lineCap = 'round';
  const darkWidth = Math.max(2.5, size * 0.22);
  const lightWidth = Math.max(1.25, size * 0.1);

  context.strokeStyle = 'rgba(4, 18, 43, 0.75)';
  context.lineWidth = darkWidth;
  context.beginPath();
  context.arc(x, y, size, 0, TAU);
  context.moveTo(x + size * 0.55, y);
  context.lineTo(x + size * 1.4, y);
  context.moveTo(x - size * 0.55, y);
  context.lineTo(x - size * 1.4, y);
  context.moveTo(x, y + size * 0.55);
  context.lineTo(x, y + size * 1.4);
  context.moveTo(x, y - size * 0.55);
  context.lineTo(x, y - size * 1.4);
  context.stroke();

  context.strokeStyle = '#e0f2fe';
  context.lineWidth = lightWidth;
  context.beginPath();
  context.arc(x, y, size, 0, TAU);
  context.moveTo(x + size * 0.55, y);
  context.lineTo(x + size * 1.4, y);
  context.moveTo(x - size * 0.55, y);
  context.lineTo(x - size * 1.4, y);
  context.moveTo(x, y + size * 0.55);
  context.lineTo(x, y + size * 1.4);
  context.moveTo(x, y - size * 0.55);
  context.lineTo(x, y - size * 1.4);
  context.stroke();

  context.fillStyle = 'rgba(4, 18, 43, 0.8)';
  context.beginPath();
  context.arc(x, y, size * 0.24, 0, TAU);
  context.fill();
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.arc(x, y, size * 0.12, 0, TAU);
  context.fill();
  context.restore();
}

export function createFlickScene(context: CanvasRenderingContext2D, options?: FlickSceneOptions): FlickScene {
  const audio = options?.audio ?? createAudioEngine();
  const now = options?.now ?? defaultNow;
  const backdrop = createSkyBackdrop(context);
  const fx: FxSystem = createFx();
  const latency = new LatencyTracker();
  const fonts = createFonts();

  let machineRef: SceneMachine | null = null;
  let runRef: RunState | null = null;
  let active = false;
  let width = 0;
  let height = 0;
  let minDim = 1;
  let phase: FlickPhase = 'playing';
  let elapsedMs = 0;
  let phaseElapsedMs = 0;

  let seed = 0;
  let drillIndex = 0;
  let spawner: TargetSpawner | null = null;
  let fxRng: Rng = createRng(1);
  let currentTarget: FlickTarget | null = null;
  let targetSpawnElapsedMs = 0;
  let spawnPending = false;

  let hits = 0;
  let misses = 0;
  let score = 0;
  let streak = 0;
  let bestStreak = 0;
  let totalHitTimeMs = 0;
  let hitFlashMs = 0;
  let hitFlashMaxMs = HIT_FLASH_MS;

  let pointerX = 0;
  let pointerY = 0;
  let pointerKnown = false;
  let hasPendingClick = false;
  let pendingClickX = 0;
  let pendingClickY = 0;
  let pendingClickTimeMs = 0;

  let scoreText = '0';
  let streakText = 'STREAK 0';
  let secondsText = '20.0';
  let lastSecondsTenth = -1;
  let summaryHitsText = '0';
  let summaryAccuracyText = '0%';
  let summaryBestText = '0';
  let summaryAvgText = '0 ms';

  const refreshScoreHud = (): void => {
    scoreText = String(score);
    streakText = `STREAK ${streak}`;
  };

  const refreshSecondsHud = (): void => {
    const timeLeft = Math.max(0, FLICK_DURATION_MS - elapsedMs);
    const tenths = Math.ceil(timeLeft / 100);
    if (tenths !== lastSecondsTenth) {
      lastSecondsTenth = tenths;
      secondsText = (tenths / 10).toFixed(1);
    }
  };

  const spawnTarget = (): void => {
    if (width <= 0 || height <= 0 || spawner === null) {
      spawnPending = true;
      return;
    }
    spawnPending = false;
    currentTarget = spawner.next(hits, width, height);
    targetSpawnElapsedMs = elapsedMs;
  };

  const updateRunStats = (hit: boolean, hitTimeMs: number): void => {
    if (runRef === null) {
      return;
    }
    const stats = runRef.drills.flick;
    if (hit) {
      stats.hits += 1;
      stats.totalHitTimeMs += hitTimeMs;
      if (streak > stats.bestStreak) {
        stats.bestStreak = streak;
      }
    } else {
      stats.misses += 1;
    }
  };

  const prepareSummary = (): void => {
    summaryHitsText = String(hits);
    summaryAccuracyText = `${accuracyPercent(hits, misses)}%`;
    summaryBestText = String(bestStreak);
    summaryAvgText = `${averageHitTimeMs(totalHitTimeMs, hits)} ms`;
  };

  const endPlaying = (): void => {
    phase = 'freeze';
    phaseElapsedMs = 0;
    currentTarget = null;
    hasPendingClick = false;
    spawnPending = false;
    audio.drillEnd();
    if (runRef !== null) {
      runRef.elapsedMs = Math.round(elapsedMs);
      runRef.score = score;
    }
  };

  const goToResults = (): void => {
    const machine = machineRef;
    if (machine === null) {
      return;
    }
    if (runRef !== null) {
      runRef.elapsedMs = Math.round(elapsedMs);
      runRef.drillIndex = Math.min(runRef.drillIndex + 1, DRILL_ORDER.length - 1);
    }
    machine.transition('results');
  };

  const consumeClick = (): void => {
    const sampleMs = Math.max(0, now() - pendingClickTimeMs);
    latency.record(sampleMs);
    const target = currentTarget;
    if (target === null) {
      return;
    }
    const targetX = target.nx * width;
    const targetY = target.ny * height;
    const targetRadius = target.r * minDim;
    const dx = pendingClickX - targetX;
    const dy = pendingClickY - targetY;
    if (dx * dx + dy * dy <= targetRadius * targetRadius) {
      const hitTimeMs = Math.max(0, elapsedMs - targetSpawnElapsedMs);
      hits += 1;
      totalHitTimeMs += hitTimeMs;
      streak += 1;
      if (streak > bestStreak) {
        bestStreak = streak;
      }
      const milestone = isStreakMilestone(streak);
      score += scoreHit(hitTimeMs, streak);
      if (runRef !== null) {
        runRef.score = score;
      }
      updateRunStats(true, hitTimeMs);
      fx.burst(targetX, targetY, targetRadius, fxRng, milestone);
      fx.addShake(milestone ? 4.5 : 2);
      audio.hit(streak);
      if (milestone) {
        audio.milestone();
      }
      hitFlashMs = milestone ? MILESTONE_FLASH_MS : HIT_FLASH_MS;
      hitFlashMaxMs = hitFlashMs;
      refreshScoreHud();
      spawnTarget();
    } else {
      misses += 1;
      streak = 0;
      score = applyMissPenalty(score);
      if (runRef !== null) {
        runRef.score = score;
      }
      updateRunStats(false, 0);
      fx.missMarker(pendingClickX, pendingClickY, Math.max(8, minDim * 0.018));
      fx.addShake(1);
      audio.miss();
      refreshScoreHud();
    }
  };

  const scene: FlickScene = {
    id: 'drill',

    enter(machine) {
      machineRef = machine;
      runRef = machine.run();
      active = true;
      context.canvas.classList.add('cursor-hidden');
      phase = 'playing';
      elapsedMs = 0;
      phaseElapsedMs = 0;
      hits = 0;
      misses = 0;
      score = 0;
      streak = 0;
      bestStreak = 0;
      totalHitTimeMs = 0;
      hitFlashMs = 0;
      hitFlashMaxMs = HIT_FLASH_MS;
      pointerKnown = false;
      hasPendingClick = false;
      currentTarget = null;
      spawnPending = false;
      if (runRef !== null) {
        seed = runRef.seed;
        drillIndex = runRef.drillIndex;
        const stats = runRef.drills.flick;
        stats.hits = 0;
        stats.misses = 0;
        stats.totalHitTimeMs = 0;
        stats.bestStreak = 0;
        runRef.score = 0;
      } else {
        seed = 0;
        drillIndex = 0;
      }
      const drillSeed = deriveDrillSeed(seed, drillIndex);
      spawner = createTargetSpawner(drillSeed);
      fxRng = createRng((drillSeed ^ FX_SEED_XOR) >>> 0);
      fx.clear();
      latency.reset();
      refreshScoreHud();
      lastSecondsTenth = -1;
      refreshSecondsHud();
      spawnTarget();
    },

    exit() {
      active = false;
      context.canvas.classList.remove('cursor-hidden');
      machineRef = null;
      runRef = null;
      currentTarget = null;
      spawner = null;
      spawnPending = false;
      hasPendingClick = false;
      pointerKnown = false;
      hits = 0;
      misses = 0;
      score = 0;
      streak = 0;
      bestStreak = 0;
      totalHitTimeMs = 0;
      elapsedMs = 0;
      phaseElapsedMs = 0;
      hitFlashMs = 0;
      fx.clear();
      latency.reset();
      audio.stopAll();
    },

    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      minDim = Math.max(1, Math.min(width, height));
      backdrop.resize(width, height);
      fonts.score = font(800, height * 0.078);
      fonts.seconds = font(800, height * 0.058);
      fonts.streak = font(700, height * 0.036);
      fonts.freezeTitle = font(800, height * 0.15);
      fonts.summaryTitle = font(800, height * 0.062);
      fonts.summaryLabel = font(600, height * 0.034);
      fonts.summaryValue = font(800, height * 0.044);
      if (active && spawnPending) {
        spawnTarget();
      }
    },

    update(dtSeconds) {
      if (!active) {
        return;
      }
      fx.update(dtSeconds);
      if (hitFlashMs > 0) {
        hitFlashMs = Math.max(0, hitFlashMs - dtSeconds * 1000);
      }
      if (phase === 'playing') {
        elapsedMs += dtSeconds * 1000;
        if (elapsedMs >= FLICK_DURATION_MS) {
          elapsedMs = FLICK_DURATION_MS;
          refreshSecondsHud();
          endPlaying();
          return;
        }
        refreshSecondsHud();
        if (hasPendingClick) {
          hasPendingClick = false;
          consumeClick();
        }
        return;
      }
      if (phase === 'freeze') {
        phaseElapsedMs += dtSeconds * 1000;
        if (phaseElapsedMs >= FLICK_FREEZE_MS) {
          phase = 'summary';
          phaseElapsedMs = 0;
          prepareSummary();
        }
        return;
      }
      phaseElapsedMs += dtSeconds * 1000;
      if (phaseElapsedMs >= FLICK_SUMMARY_MS) {
        goToResults();
      }
    },

    render(ctx) {
      if (width <= 0 || height <= 0) {
        return;
      }
      backdrop.paint(ctx);
      const shakeX = fx.shakeX();
      const shakeY = fx.shakeY();
      ctx.save();
      ctx.translate(shakeX, shakeY);

      if (phase === 'playing' && currentTarget !== null) {
        const targetX = currentTarget.nx * width;
        const targetY = currentTarget.ny * height;
        const targetRadius = currentTarget.r * minDim;
        const ageMs = Math.max(0, elapsedMs - targetSpawnElapsedMs);
        drawTarget(ctx, targetX, targetY, targetRadius, ageMs);
      }

      fx.render(ctx);

      const timeFraction = Math.max(0, Math.min(1, (FLICK_DURATION_MS - elapsedMs) / FLICK_DURATION_MS));
      const streakFlash = hitFlashMaxMs > 0 ? hitFlashMs / hitFlashMaxMs : 0;
      drawHud(
        ctx,
        width,
        height,
        fonts,
        scoreText,
        streakText,
        secondsText,
        streak,
        timeFraction,
        streakFlash,
      );

      if (phase === 'freeze') {
        const fade = 1 - Math.min(1, phaseElapsedMs / FLICK_FREEZE_MS) * 0.25;
        ctx.globalAlpha = fade;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = fonts.freezeTitle;
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = 'rgba(125, 211, 252, 0.8)';
        ctx.shadowBlur = height * 0.03;
        ctx.fillText('TIME', width / 2, height * 0.5);
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      if (phase === 'summary') {
        drawSummary(
          ctx,
          width,
          height,
          fonts,
          summaryHitsText,
          summaryAccuracyText,
          summaryBestText,
          summaryAvgText,
        );
      }

      if (pointerKnown) {
        drawCrosshair(ctx, pointerX, pointerY, minDim);
      }
    },

    pointerDown(point) {
      if (!active) {
        return;
      }
      audio.unlock();
      pointerX = point.x;
      pointerY = point.y;
      pointerKnown = true;
      if (phase === 'summary') {
        goToResults();
        return;
      }
      if (phase !== 'playing') {
        return;
      }
      hasPendingClick = true;
      pendingClickX = point.x;
      pendingClickY = point.y;
      pendingClickTimeMs = point.timeMs;
    },

    pointerMove(point) {
      if (!active) {
        return;
      }
      pointerX = point.x;
      pointerY = point.y;
      pointerKnown = true;
    },

    pointerUp() {
      // Flick uses pointerdown only.
    },

    phase() {
      return active ? phase : null;
    },

    targetView() {
      if (!active || phase !== 'playing' || currentTarget === null) {
        return null;
      }
      return {
        nx: currentTarget.nx,
        ny: currentTarget.ny,
        r: currentTarget.r,
      };
    },

    statsSnapshot() {
      if (!active) {
        return null;
      }
      return {
        hits,
        misses,
        score,
        streak,
        bestStreak,
        accuracyPct: accuracyPercent(hits, misses),
        avgHitTimeMs: averageHitTimeMs(totalHitTimeMs, hits),
        elapsedMs: Math.round(elapsedMs),
        timeLeftMs: Math.max(0, Math.round(FLICK_DURATION_MS - elapsedMs)),
      };
    },

    latencyStats() {
      if (!active) {
        return null;
      }
      return latency.stats();
    },
  };

  return scene;
}
