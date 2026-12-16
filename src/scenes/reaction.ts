import type { AudioEngine } from '../engine/audio';
import { createAudioEngine } from '../engine/audio';
import type { Rng } from '../engine/rng';
import { createRng } from '../engine/rng';
import type { RunState, Scene, SceneMachine } from '../engine/scenes';
import type { FxSystem } from '../game/fx';
import { createFx } from '../game/fx';
import type { ReactionTarget } from '../game/reaction';
import {
  nextReactionWaitMs,
  pickReactionTarget,
  REACTION_DURATION_MS,
  REACTION_EARLY_FLASH_MS,
  REACTION_FEEDBACK_MS,
  REACTION_FLASH_TIMEOUT_MS
} from '../game/reaction';
import { advanceDrillAfterEnd } from '../game/run-flow';
import type { ReactionGrade, ReactionStatsSnapshot } from '../game/scoring';
import {
  applyReactionFalseStartPenalty,
  applyReactionMissPenalty,
  reactionGrade,
  reactionScore
} from '../game/scoring';
import { deriveDrillSeed } from '../game/targets';
import { font } from './draw';
import { createSkyBackdrop } from './sky';

const TAU = Math.PI * 2;
const FX_SEED_XOR = 0x2f6e2b1;
const HUD_TOP_PAD = 0.02;
const HUD_SIDE_PAD = 0.05;
const FLASH_POP_MS = 90;
const FLASH_FADE_MS = 180;

export type ReactionPhase = 'wait' | 'flash' | 'feedback';

export interface ReactionSceneOptions {
  readonly audio?: AudioEngine;
  readonly now?: () => number;
}

export interface ReactionScene extends Scene {
  phase(): ReactionPhase | null;
  targetView(): ReactionTarget | null;
  statsSnapshot(): ReactionStatsSnapshot | null;
}

interface ReactionFonts {
  score: string;
  seconds: string;
  wait: string;
  reaction: string;
  early: string;
  label: string;
}

function defaultNow(): number {
  return performance.now();
}

function createFonts(): ReactionFonts {
  return {
    score: '',
    seconds: '',
    wait: '',
    reaction: '',
    early: '',
    label: '',
  };
}

function gradeColor(grade: ReactionGrade): string {
  if (grade === 'fast') {
    return '#ffffff';
  }
  if (grade === 'ok') {
    return '#7dd3fc';
  }
  return '#cbd5e1';
}

function drawFlashOrb(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  ageMs: number,
  fadeMs: number,
): void {
  const popT = Math.min(1, Math.max(0, ageMs / FLASH_POP_MS));
  const pop = 1 - (1 - popT) * (1 - popT);
  const fadeT = fadeMs > 0 ? Math.min(1, Math.max(0, fadeMs / FLASH_FADE_MS)) : 1;
  const r = radius * (0.78 + 0.22 * pop) * (0.7 + 0.3 * fadeT);
  const alpha = fadeT;

  context.save();
  context.globalAlpha = alpha;
  context.globalCompositeOperation = 'lighter';
  context.fillStyle = '#fde68a';
  context.globalAlpha = 0.32 * alpha;
  context.beginPath();
  context.arc(x, y, r * 1.9, 0, TAU);
  context.fill();
  context.fillStyle = '#7dd3fc';
  context.globalAlpha = 0.5 * alpha;
  context.beginPath();
  context.arc(x, y, r * 1.35, 0, TAU);
  context.fill();
  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = alpha;
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.arc(x, y, r * 0.92, 0, TAU);
  context.fill();
  context.strokeStyle = '#fef3c7';
  context.lineWidth = Math.max(2, r * 0.16);
  context.beginPath();
  context.arc(x, y, r * 1.08, 0, TAU);
  context.stroke();
  context.fillStyle = '#38bdf8';
  context.beginPath();
  context.arc(x, y, r * 0.32, 0, TAU);
  context.fill();
  context.restore();
}

export function createReactionScene(context: CanvasRenderingContext2D, options?: ReactionSceneOptions): ReactionScene {
  const audio = options?.audio ?? createAudioEngine();
  const now = options?.now ?? defaultNow;
  const backdrop = createSkyBackdrop(context);
  const fx: FxSystem = createFx();
  const fonts = createFonts();

  let machineRef: SceneMachine | null = null;
  let runRef: RunState | null = null;
  let active = false;
  let done = false;
  let width = 0;
  let height = 0;
  let minDim = 1;

  let seed = 0;
  let drillIndex = 0;
  let rng: Rng = createRng(1);
  let fxRng: Rng = createRng(1);

  let phase: ReactionPhase = 'wait';
  let elapsedMs = 0;
  let phaseElapsedMs = 0;
  let waitMs = 0;
  let target: ReactionTarget | null = null;
  let flashSpawnTimeMs = 0;
  let earlyFlashMs = 0;

  let baseScore = 0;
  let drillScore = 0;
  let hits = 0;
  let misses = 0;
  let falseStarts = 0;
  let totalHitTimeMs = 0;
  let lastReactionMs: number | null = null;
  let lastGrade: ReactionGrade = 'ok';

  let scoreText = '0';
  let secondsText = '20.0';
  let lastSecondsTenth = -1;
  let hitsText = 'HITS 0';
  let falseText = 'EARLY 0';

  const refreshScoreHud = (): void => {
    scoreText = String(Math.max(0, baseScore + drillScore));
    hitsText = `HITS ${hits}`;
    falseText = `EARLY ${falseStarts}`;
  };

  const refreshSecondsHud = (): void => {
    const timeLeft = Math.max(0, REACTION_DURATION_MS - elapsedMs);
    const tenths = Math.ceil(timeLeft / 100);
    if (tenths !== lastSecondsTenth) {
      lastSecondsTenth = tenths;
      secondsText = (tenths / 10).toFixed(1);
    }
  };

  const syncRunScore = (): void => {
    if (runRef !== null) {
      runRef.score = Math.max(0, baseScore + drillScore);
    }
  };

  const scheduleWait = (): void => {
    phase = 'wait';
    phaseElapsedMs = 0;
    waitMs = nextReactionWaitMs(rng);
    target = pickReactionTarget(rng);
  };

  const finish = (): void => {
    if (done) {
      return;
    }
    done = true;
    syncRunScore();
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
    machine.transition('intro');
  };

  const registerFalseStart = (): void => {
    falseStarts += 1;
    drillScore = applyReactionFalseStartPenalty(drillScore);
    if (runRef !== null) {
      runRef.drills.reaction.falseStarts = falseStarts;
    }
    syncRunScore();
    earlyFlashMs = REACTION_EARLY_FLASH_MS;
    audio.miss();
    fx.addShake(1.5);
    refreshScoreHud();
    scheduleWait();
  };

  const registerFlashHit = (clickX: number, clickY: number, clickTimeMs: number): void => {
    const currentTarget = target;
    if (currentTarget === null) {
      return;
    }
    const targetX = currentTarget.nx * width;
    const targetY = currentTarget.ny * height;
    const targetRadius = currentTarget.r * minDim;
    const dx = clickX - targetX;
    const dy = clickY - targetY;
    if (dx * dx + dy * dy <= targetRadius * targetRadius) {
      const reactionMs = Math.max(0, Math.round(clickTimeMs - flashSpawnTimeMs));
      hits += 1;
      totalHitTimeMs += reactionMs;
      drillScore += reactionScore(reactionMs);
      lastReactionMs = reactionMs;
      lastGrade = reactionGrade(reactionMs);
      if (runRef !== null) {
        const stats = runRef.drills.reaction;
        stats.hits = hits;
        stats.totalHitTimeMs = totalHitTimeMs;
        stats.reactionMs.push(reactionMs);
      }
      syncRunScore();
      fx.burst(targetX, targetY, targetRadius, fxRng, false);
      fx.addShake(2);
      audio.hit(Math.min(hits, 8));
      phase = 'feedback';
      phaseElapsedMs = 0;
      refreshScoreHud();
    } else {
      misses += 1;
      drillScore = applyReactionMissPenalty(drillScore);
      if (runRef !== null) {
        runRef.drills.reaction.misses = misses;
      }
      syncRunScore();
      fx.missMarker(clickX, clickY, Math.max(8, minDim * 0.018));
      fx.addShake(1);
      audio.miss();
      refreshScoreHud();
    }
  };

  const scene: ReactionScene = {
    id: 'drill',

    enter(machine) {
      machineRef = machine;
      runRef = machine.run();
      active = true;
      done = false;
      context.canvas.classList.add('cursor-hidden');
      elapsedMs = 0;
      phaseElapsedMs = 0;
      earlyFlashMs = 0;
      hits = 0;
      misses = 0;
      falseStarts = 0;
      totalHitTimeMs = 0;
      drillScore = 0;
      lastReactionMs = null;
      lastGrade = 'ok';
      if (runRef !== null) {
        seed = runRef.seed;
        drillIndex = runRef.drillIndex;
        baseScore = runRef.score;
        const stats = runRef.drills.reaction;
        stats.hits = 0;
        stats.misses = 0;
        stats.totalHitTimeMs = 0;
        stats.bestStreak = 0;
        stats.falseStarts = 0;
        stats.reactionMs.length = 0;
      } else {
        seed = 0;
        drillIndex = 0;
        baseScore = 0;
      }
      const drillSeed = deriveDrillSeed(seed, drillIndex);
      rng = createRng(drillSeed);
      fxRng = createRng((drillSeed ^ FX_SEED_XOR) >>> 0);
      fx.clear();
      refreshScoreHud();
      lastSecondsTenth = -1;
      refreshSecondsHud();
      scheduleWait();
    },

    exit() {
      active = false;
      done = false;
      context.canvas.classList.remove('cursor-hidden');
      machineRef = null;
      runRef = null;
      target = null;
      rng = createRng(1);
      fxRng = createRng(1);
      phase = 'wait';
      elapsedMs = 0;
      phaseElapsedMs = 0;
      waitMs = 0;
      earlyFlashMs = 0;
      hits = 0;
      misses = 0;
      falseStarts = 0;
      totalHitTimeMs = 0;
      drillScore = 0;
      baseScore = 0;
      lastReactionMs = null;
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
      fonts.wait = font(700, height * 0.052);
      fonts.reaction = font(800, height * 0.17);
      fonts.early = font(800, height * 0.1);
      fonts.label = font(700, height * 0.03);
    },

    update(dtSeconds) {
      if (!active || done) {
        return;
      }
      const dtMs = Math.max(0, dtSeconds * 1000);
      fx.update(dtSeconds);
      elapsedMs += dtMs;
      if (elapsedMs >= REACTION_DURATION_MS) {
        elapsedMs = REACTION_DURATION_MS;
        finish();
        return;
      }
      phaseElapsedMs += dtMs;
      if (earlyFlashMs > 0) {
        earlyFlashMs = Math.max(0, earlyFlashMs - dtMs);
      }
      refreshSecondsHud();
      if (phase === 'wait') {
        if (phaseElapsedMs >= waitMs) {
          phase = 'flash';
          phaseElapsedMs = 0;
          flashSpawnTimeMs = now();
        }
        return;
      }
      if (phase === 'flash') {
        if (phaseElapsedMs >= REACTION_FLASH_TIMEOUT_MS) {
          misses += 1;
          drillScore = applyReactionMissPenalty(drillScore);
          if (runRef !== null) {
            runRef.drills.reaction.misses = misses;
          }
          syncRunScore();
          audio.miss();
          refreshScoreHud();
          scheduleWait();
        }
        return;
      }
      if (phaseElapsedMs >= REACTION_FEEDBACK_MS) {
        scheduleWait();
      }
    },

    render() {
      if (!active) {
        return;
      }
      const ctx = context;
      backdrop.paint(ctx);
      fx.render(ctx);

      const currentTarget = target;
      if (phase === 'wait') {
        const centerX = width / 2;
        const centerY = height * 0.54;
        const breathe = 0.5 + 0.5 * Math.sin(elapsedMs * 0.0022);
        const ringRadius = minDim * (0.04 + 0.006 * breathe);
        ctx.save();
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.lineWidth = Math.max(3, minDim * 0.006);
        ctx.beginPath();
        ctx.arc(centerX, centerY, ringRadius, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = 'rgba(125, 211, 252, 0.28)';
        ctx.beginPath();
        ctx.arc(centerX, centerY, ringRadius * 0.45, 0, TAU);
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = fonts.wait;
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText('Wait for it', centerX, centerY + minDim * 0.11);
        ctx.restore();
      } else if (phase === 'flash' && currentTarget !== null) {
        const targetX = currentTarget.nx * width;
        const targetY = currentTarget.ny * height;
        const targetRadius = currentTarget.r * minDim;
        drawFlashOrb(ctx, targetX, targetY, targetRadius, phaseElapsedMs, 1);
      } else if (phase === 'feedback' && currentTarget !== null) {
        const targetX = currentTarget.nx * width;
        const targetY = currentTarget.ny * height;
        const targetRadius = currentTarget.r * minDim;
        const fade = Math.max(0, REACTION_FEEDBACK_MS - phaseElapsedMs);
        drawFlashOrb(ctx, targetX, targetY, targetRadius, FLASH_POP_MS, fade);
        if (lastReactionMs !== null) {
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = fonts.reaction;
          ctx.fillStyle = gradeColor(lastGrade);
          ctx.shadowColor = 'rgba(125, 211, 252, 0.75)';
          ctx.shadowBlur = height * 0.02;
          ctx.fillText(`${lastReactionMs} ms`, width / 2, height * 0.5);
          ctx.restore();
        }
      }

      if (earlyFlashMs > 0) {
        const alpha = Math.min(1, earlyFlashMs / (REACTION_EARLY_FLASH_MS * 0.5));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = fonts.early;
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = 'rgba(4, 18, 43, 0.85)';
        ctx.lineWidth = Math.max(3, height * 0.008);
        ctx.strokeText('TOO EARLY', width / 2, height * 0.68);
        ctx.fillText('TOO EARLY', width / 2, height * 0.68);
        ctx.restore();
      }

      const barX = width * HUD_SIDE_PAD;
      const barW = width - barX * 2;
      const barY = height * HUD_TOP_PAD;
      const barH = Math.max(6, height * 0.012);
      const ratio = Math.max(0, 1 - elapsedMs / REACTION_DURATION_MS);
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
      ctx.fillText(hitsText, barX, barY + barH + height * 0.12);
      ctx.textAlign = 'right';
      ctx.fillStyle = falseStarts > 0 ? '#fbbf24' : '#bae6fd';
      ctx.fillText(falseText, barX + barW, barY + barH + height * 0.12);
      ctx.restore();
    },

    pointerDown(point) {
      if (!active || done) {
        return;
      }
      if (phase === 'wait') {
        registerFalseStart();
        return;
      }
      if (phase === 'flash') {
        registerFlashHit(point.x, point.y, point.timeMs);
      }
    },

    pointerMove() {
      // Reaction only samples pointerdown timestamps.
    },

    pointerUp() {
      // Reaction only samples pointerdown timestamps.
    },

    phase() {
      return active && !done ? phase : null;
    },

    targetView() {
      if (!active || done || phase !== 'flash' || target === null) {
        return null;
      }
      return target;
    },

    statsSnapshot() {
      if (!active) {
        return null;
      }
      let best: number | null = null;
      if (runRef !== null) {
        for (const value of runRef.drills.reaction.reactionMs) {
          if (best === null || value < best) {
            best = value;
          }
        }
      }
      return {
        phase,
        hits,
        misses,
        falseStarts,
        score: Math.max(0, baseScore + drillScore),
        lastReactionMs,
        bestReactionMs: best,
        reactionMs: runRef !== null ? runRef.drills.reaction.reactionMs : [],
        elapsedMs,
        timeLeftMs: Math.max(0, REACTION_DURATION_MS - elapsedMs),
      };
    },
  };

  return scene;
}
