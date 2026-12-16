import type { AudioEngine } from '../engine/audio';
import type { Scene, SceneMachine } from '../engine/scenes';
import { createRunState } from '../engine/scenes';
import { NORMAL_TIME_SCALE } from '../engine/timescale';
import { createIdleTimer } from '../game/idle';
import type { ScoreSink } from '../game/leaderboard';
import { sinkPersists } from '../game/leaderboard';
import type { ProBenchmarkProvider, ProBenchmarks, ProBucket, ProResultsCopy } from '../game/pro';
import { buildProResultsCopy, hasProBenchmarkData, PRO_BUCKET_OPTIONS } from '../game/pro';
import { nextRankMinScore, RANK_TITLES } from '../game/ranks';
import type { ResultsSummary } from '../game/scoring';
import { summarizeRun } from '../game/scoring';
import type { NormalizedRect, PixelRect } from '../game/view';
import { containsPoint, makeRect, normalizeRect } from '../game/view';
import { drawActionButton, drawPanel, SKY_ACCENT, SKY_MUTED, SKY_TEXT, SKY_WHITE } from './chrome';
import { font } from './draw';
import { createSkyBackdrop } from './sky';

export const RESULTS_IDLE_SECONDS = 15;
export const RANK_REVEAL_SECONDS = 0.65;
export const PRO_COMING_SOON_TEXT = 'Beat the Pro mode coming soon';
export const GRID_ATTRIBUTION =
  'Match data is provided by GRID. This project is not endorsed by Riot Games.';
export const RESULTS_ENTER_LABEL = 'ENTER INITIALS';
export const RESULTS_NEXT_LABEL = 'NEXT PLAYER';
export const TEST_RUN_NOTE = 'Test run: not ranked';
export const NOT_PERSISTED_NOTE = 'Scores not persisted on this device';

const STAT_LABELS: readonly string[] = [
  'Best reaction',
  'Typical reaction',
  'Accuracy',
  'Best flick streak',
  'Track coverage',
];

const EMPTY_STAT_VALUES: readonly string[] = ['--', '--', '0%', '0', '0%'];

export interface ResultsSceneOptions {
  readonly audio: AudioEngine;
  readonly proProviders: Readonly<Record<ProBucket, ProBenchmarkProvider>>;
  readonly sink?: ScoreSink;
  readonly timeScale?: number;
}

export interface ProChipDebugView {
  readonly bucket: ProBucket;
  readonly label: string;
  readonly rect: NormalizedRect;
}

export interface ResultsDebugView {
  readonly summary: ResultsSummary;
  readonly revealed: boolean;
  readonly enterInitials: NormalizedRect;
  readonly nextPlayer: NormalizedRect;
  readonly testRun: boolean;
  readonly testRunNote: string | null;
  readonly persistNote: string | null;
  readonly proBucket: ProBucket;
  readonly proChips: readonly ProChipDebugView[];
  readonly proCopy: ProResultsCopy | null;
  readonly proComingSoon: boolean;
}

interface ProChipLayout {
  readonly bucket: ProBucket;
  readonly label: string;
  readonly rect: PixelRect;
}

export interface ResultsSceneHandle {
  readonly scene: Scene;
  debugView(): ResultsDebugView | null;
}

function emptySummary(): ResultsSummary {
  return summarizeRun(createRunState(0));
}

function statValuesFor(summary: ResultsSummary): readonly string[] {
  return [
    summary.bestReactionMs === null ? '--' : `${summary.bestReactionMs} ms`,
    summary.medianReactionMs === null ? '--' : `${summary.medianReactionMs} ms`,
    `${summary.accuracyPct}%`,
    String(summary.bestFlickStreak),
    `${summary.trackCoveragePct}%`,
  ];
}

function nextRankTextFor(summary: ResultsSummary): string {
  const next = nextRankMinScore(summary.totalScore);
  return next === null ? 'TOP OF THE SKY' : `NEXT RANK AT ${next}`;
}

function easeOutCubic(value: number): number {
  const clamped = Math.min(1, Math.max(0, value));
  const inverse = 1 - clamped;
  return 1 - inverse * inverse * inverse;
}

function isTestRun(timeScale: number | undefined): boolean {
  return timeScale !== undefined && timeScale !== NORMAL_TIME_SCALE;
}

function testRunNoteFor(timeScale: number | undefined): string | null {
  return isTestRun(timeScale) ? TEST_RUN_NOTE : null;
}

function persistNoteFor(sink: ScoreSink | undefined): string | null {
  return sink !== undefined && !sinkPersists(sink) ? NOT_PERSISTED_NOTE : null;
}

function drawNotice(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  height: number,
  textColor: string,
): void {
  const paddingX = height * 0.02;
  const boxHeight = height * 0.05;
  ctx.save();
  const textWidth = ctx.measureText(text).width;
  const boxWidth = textWidth + paddingX * 2;
  ctx.beginPath();
  ctx.roundRect(centerX - boxWidth / 2, centerY - boxHeight / 2, boxWidth, boxHeight, boxHeight / 2);
  ctx.fillStyle = 'rgba(4, 18, 43, 0.78)';
  ctx.fill();
  ctx.lineWidth = Math.max(1, height * 0.0025);
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textColor;
  ctx.fillText(text, centerX, centerY);
  ctx.restore();
}

export function createResultsScene(
  context: CanvasRenderingContext2D,
  options: ResultsSceneOptions,
): ResultsSceneHandle {
  const backdrop = createSkyBackdrop(context);
  const idle = createIdleTimer();
  let machineRef: SceneMachine | null = null;
  let active = false;
  let width = 0;
  let height = 0;
  let time = 0;
  let rankReveal = 0;
  let fanfarePlayed = false;
  let summary: ResultsSummary = emptySummary();
  let selectedBucket: ProBucket = 'americas';
  let proBenchmarks: ProBenchmarks | null = null;
  let proCopy: ProResultsCopy | null = null;
  let proChips: readonly ProChipLayout[] = [];
  let statValues: readonly string[] = EMPTY_STAT_VALUES;
  let scoreText = '0';
  let rankMetaText = '';
  let nextRankText = '';
  let seedText = 'Seed 0';

  let scoreLabelFont = '';
  let scoreFont = '';
  let rankFont = '';
  let rankMetaFont = '';
  let statLabelFont = '';
  let statValueFont = '';
  let cardTitleFont = '';
  let chipFont = '';
  let proChipFont = '';
  let proHeadlineFont = '';
  let proDetailFont = '';
  let proReactionFont = '';
  let proStandingFont = '';
  let proTradeFont = '';
  let buttonFont = '';
  let footerFont = '';
  let seedFont = '';
  let noteFont = '';
  let panelRadius = 0;

  let statsRect: PixelRect = makeRect(0, 0, 0, 0);
  let proRect: PixelRect = makeRect(0, 0, 0, 0);
  let chipRect: PixelRect = makeRect(0, 0, 0, 0);
  let enterRect: PixelRect = makeRect(0, 0, 0, 0);
  let nextRect: PixelRect = makeRect(0, 0, 0, 0);

  function resetRunDisplay(): void {
    summary = emptySummary();
    selectedBucket = 'americas';
    proBenchmarks = null;
    proCopy = null;
    statValues = EMPTY_STAT_VALUES;
    scoreText = '0';
    rankMetaText = '';
    nextRankText = '';
    seedText = 'Seed 0';
  }

  function refreshProCopy(): void {
    proBenchmarks = options.proProviders[selectedBucket].load();
    proCopy = buildProResultsCopy(proBenchmarks, summary.medianReactionMs);
  }

  const scene: Scene = {
    id: 'results',
    enter(machine) {
      machineRef = machine;
      active = true;
      time = 0;
      rankReveal = 0;
      fanfarePlayed = false;
      idle.reset();
      const run = machine.run();
      summary = summarizeRun(run ?? createRunState(0));
      scoreText = summary.totalScore.toLocaleString('en-US');
      statValues = statValuesFor(summary);
      rankMetaText = `RANK ${summary.rankIndex + 1} OF ${RANK_TITLES.length}`;
      nextRankText = nextRankTextFor(summary);
      seedText = `Seed ${summary.seed}`;
      selectedBucket = 'americas';
      refreshProCopy();
    },
    exit() {
      machineRef = null;
      active = false;
      idle.reset();
      time = 0;
      rankReveal = 0;
      fanfarePlayed = false;
      resetRunDisplay();
      options.audio.stopAll();
    },
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      backdrop.resize(width, height);
      if (width <= 0 || height <= 0) {
        return;
      }
      scoreLabelFont = font(700, height * 0.028);
      scoreFont = font(800, height * 0.125);
      rankFont = font(800, height * 0.075);
      rankMetaFont = font(600, height * 0.026);
      statLabelFont = font(500, height * 0.028);
      statValueFont = font(700, height * 0.032);
      cardTitleFont = font(700, height * 0.024);
      chipFont = font(600, height * 0.026);
      proChipFont = font(600, height * 0.0185);
      proHeadlineFont = font(700, height * 0.0215);
      proDetailFont = font(600, height * 0.02);
      proReactionFont = font(600, height * 0.0185);
      proStandingFont = font(500, height * 0.0155);
      proTradeFont = font(500, height * 0.0165);
      buttonFont = font(700, height * 0.03);
      footerFont = font(500, height * 0.0185);
      seedFont = font(500, height * 0.0165);
      noteFont = font(700, height * 0.025);
      panelRadius = Math.min(width, height) * 0.02;

      statsRect = makeRect(width * 0.48, height * 0.11, width * 0.46, height * 0.34);
      proRect = makeRect(width * 0.48, height * 0.47, width * 0.46, height * 0.315);
      enterRect = makeRect(width * 0.17, height * 0.805, width * 0.3, height * 0.085);
      nextRect = makeRect(width * 0.53, height * 0.805, width * 0.3, height * 0.085);

      context.save();
      context.font = chipFont;
      const chipTextWidth = context.measureText(PRO_COMING_SOON_TEXT).width;
      context.restore();
      const chipHeight = height * 0.058;
      const chipWidth = chipTextWidth + height * 0.05;
      chipRect = makeRect(
        proRect.x + (proRect.w - chipWidth) / 2,
        proRect.y + proRect.h * 0.62 - chipHeight / 2,
        chipWidth,
        chipHeight,
      );

      const padX = proRect.w * 0.07;
      const gap = height * 0.012;
      const selectorHeight = height * 0.036;
      const selectorWidth = (proRect.w - padX * 2 - gap) / 2;
      const rowGap = height * 0.011;
      const firstRowY = proRect.y + proRect.h * 0.215 - selectorHeight / 2;
      const chips: ProChipLayout[] = [];
      for (let i = 0; i < PRO_BUCKET_OPTIONS.length; i += 1) {
        const option = PRO_BUCKET_OPTIONS[i];
        if (option === undefined) {
          continue;
        }
        const column = i % 2;
        const row = Math.floor(i / 2);
        chips.push({
          bucket: option.bucket,
          label: option.label,
          rect: makeRect(
            proRect.x + padX + column * (selectorWidth + gap),
            firstRowY + row * (selectorHeight + rowGap),
            selectorWidth,
            selectorHeight,
          ),
        });
      }
      proChips = chips;
    },
    update(dtSeconds) {
      if (!active) {
        return;
      }
      time += dtSeconds;
      idle.update(dtSeconds);
      if (rankReveal < 1) {
        rankReveal = Math.min(1, rankReveal + dtSeconds / RANK_REVEAL_SECONDS);
        if (!fanfarePlayed && rankReveal >= 0.12) {
          fanfarePlayed = true;
          options.audio.rankFanfare();
        }
      }
      if (idle.expired(RESULTS_IDLE_SECONDS) && machineRef !== null) {
        machineRef.transition('attract');
      }
    },
    render(ctx) {
      if (!active || width <= 0 || height <= 0) {
        return;
      }
      backdrop.paint(ctx);

      const leftCenterX = width * 0.24;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = scoreLabelFont;
      ctx.fillStyle = SKY_MUTED;
      ctx.fillText('TOTAL SCORE', leftCenterX, height * 0.105);

      ctx.font = scoreFont;
      ctx.fillStyle = SKY_TEXT;
      ctx.shadowColor = 'rgba(125, 211, 252, 0.55)';
      ctx.shadowBlur = height * 0.018;
      ctx.fillText(scoreText, leftCenterX, height * 0.22);
      ctx.shadowBlur = 0;

      const reveal = easeOutCubic(rankReveal);
      const scale = 0.72 + 0.28 * reveal + Math.sin(rankReveal * Math.PI) * 0.05;
      const glowPulse = 0.85 + 0.15 * Math.sin(time * 2.6);
      const glowBlur = height * (0.012 + 0.045 * reveal) * glowPulse;
      const revealAlpha = Math.min(1, rankReveal * 2.5);
      ctx.save();
      ctx.translate(leftCenterX, height * 0.36);
      ctx.scale(scale, scale);
      ctx.font = rankFont;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = summary.rankTitle === 'Cloud 9' ? '#fde68a' : SKY_WHITE;
      ctx.shadowColor = 'rgba(125, 211, 252, 0.9)';
      ctx.shadowBlur = glowBlur;
      ctx.globalAlpha = revealAlpha;
      ctx.fillText(summary.rankTitle, 0, 0);
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = rankMetaFont;
      ctx.fillStyle = SKY_TEXT;
      ctx.globalAlpha = revealAlpha;
      ctx.fillText(rankMetaText, leftCenterX, height * 0.43);
      ctx.fillStyle = SKY_MUTED;
      ctx.fillText(nextRankText, leftCenterX, height * 0.475);
      ctx.globalAlpha = 1;

      const testRunNote = testRunNoteFor(options.timeScale);
      const persistNote = persistNoteFor(options.sink);
      ctx.font = noteFont;
      if (testRunNote !== null) {
        drawNotice(ctx, testRunNote, leftCenterX, height * 0.545, height, '#fde68a');
      }
      if (persistNote !== null) {
        const noteY = testRunNote !== null ? height * 0.595 : height * 0.545;
        drawNotice(ctx, persistNote, leftCenterX, noteY, height, '#fecaca');
      }

      drawPanel(ctx, statsRect, panelRadius);
      const statsPadX = statsRect.w * 0.07;
      ctx.textBaseline = 'middle';
      ctx.font = cardTitleFont;
      ctx.textAlign = 'left';
      ctx.fillStyle = SKY_ACCENT;
      ctx.fillText('RUN STATS', statsRect.x + statsPadX, statsRect.y + statsRect.h * 0.075);
      for (let i = 0; i < STAT_LABELS.length; i += 1) {
        const label = STAT_LABELS[i];
        const value = statValues[i];
        if (label === undefined || value === undefined) {
          continue;
        }
        const rowY = statsRect.y + statsRect.h * (0.2 + i * 0.165);
        ctx.font = statLabelFont;
        ctx.textAlign = 'left';
        ctx.fillStyle = SKY_MUTED;
        ctx.fillText(label, statsRect.x + statsPadX, rowY);
        ctx.font = statValueFont;
        ctx.textAlign = 'right';
        ctx.fillStyle = SKY_WHITE;
        ctx.fillText(value, statsRect.x + statsRect.w - statsPadX, rowY);
      }

      drawPanel(ctx, proRect, panelRadius);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = cardTitleFont;
      ctx.fillStyle = SKY_ACCENT;
      ctx.fillText('BEAT THE PRO', proRect.x + statsPadX, proRect.y + proRect.h * 0.085);
      if (proCopy === null || !hasProBenchmarkData(proBenchmarks)) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(chipRect.x, chipRect.y, chipRect.w, chipRect.h, chipRect.h / 2);
        ctx.fillStyle = 'rgba(125, 211, 252, 0.16)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = SKY_ACCENT;
        ctx.stroke();
        ctx.font = chipFont;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = SKY_WHITE;
        ctx.fillText(PRO_COMING_SOON_TEXT, chipRect.x + chipRect.w / 2, chipRect.y + chipRect.h / 2);
        ctx.restore();
      } else {
        for (const chip of proChips) {
          const selected = chip.bucket === selectedBucket;
          ctx.beginPath();
          ctx.roundRect(chip.rect.x, chip.rect.y, chip.rect.w, chip.rect.h, chip.rect.h / 2);
          ctx.fillStyle = selected ? 'rgba(125, 211, 252, 0.32)' : 'rgba(4, 18, 43, 0.55)';
          ctx.fill();
          ctx.lineWidth = Math.max(1, height * 0.0025);
          ctx.strokeStyle = selected ? SKY_ACCENT : 'rgba(125, 211, 252, 0.35)';
          ctx.stroke();
          ctx.font = proChipFont;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = selected ? SKY_WHITE : SKY_MUTED;
          ctx.fillText(chip.label, chip.rect.x + chip.rect.w / 2, chip.rect.y + chip.rect.h / 2);
        }

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const lineStart = proRect.y + proRect.h * 0.485;
        const lineStep = proRect.h * 0.102;
        let lineIndex = 0;
        if (proCopy.headline !== null) {
          ctx.font = proHeadlineFont;
          ctx.fillStyle = SKY_WHITE;
          ctx.fillText(proCopy.headline, proRect.x + statsPadX, lineStart + lineIndex * lineStep);
          lineIndex += 1;
        }
        if (proCopy.detail !== null) {
          ctx.font = proDetailFont;
          ctx.fillStyle = SKY_TEXT;
          ctx.fillText(proCopy.detail, proRect.x + statsPadX, lineStart + lineIndex * lineStep);
          lineIndex += 1;
        }
        if (proCopy.reactionLine !== null) {
          ctx.font = proReactionFont;
          ctx.fillStyle = SKY_ACCENT;
          ctx.fillText(proCopy.reactionLine, proRect.x + statsPadX, lineStart + lineIndex * lineStep);
          lineIndex += 1;
        }
        if (proCopy.note !== '') {
          ctx.font = proStandingFont;
          ctx.fillStyle = SKY_MUTED;
          ctx.fillText(proCopy.note, proRect.x + statsPadX, lineStart + lineIndex * lineStep);
          lineIndex += 1;
        }
        if (proCopy.tradeLine !== null) {
          ctx.font = proTradeFont;
          ctx.fillStyle = SKY_TEXT;
          ctx.fillText(proCopy.tradeLine, proRect.x + statsPadX, lineStart + lineIndex * lineStep);
        }
      }

      drawActionButton(ctx, enterRect, RESULTS_ENTER_LABEL, 'primary', buttonFont, panelRadius);
      drawActionButton(ctx, nextRect, RESULTS_NEXT_LABEL, 'secondary', buttonFont, panelRadius);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = footerFont;
      ctx.fillStyle = '#0b2f66';
      ctx.fillText(GRID_ATTRIBUTION, width / 2, height * 0.944);
      ctx.font = seedFont;
      ctx.fillStyle = 'rgba(4, 18, 43, 0.78)';
      ctx.fillText(seedText, width / 2, height * 0.972);
    },
    pointerDown(point) {
      idle.reset();
      if (machineRef === null) {
        return;
      }
      if (proCopy !== null) {
        for (const chip of proChips) {
          if (containsPoint(chip.rect, point.x, point.y)) {
            selectedBucket = chip.bucket;
            refreshProCopy();
            return;
          }
        }
      }
      if (containsPoint(enterRect, point.x, point.y)) {
        machineRef.transition('initials');
        return;
      }
      if (containsPoint(nextRect, point.x, point.y)) {
        machineRef.transition('attract');
      }
    },
    pointerMove() {
      idle.reset();
    },
    pointerUp() {
      idle.reset();
    },
  };

  return {
    scene,
    debugView() {
      if (!active) {
        return null;
      }
      return {
        summary,
        revealed: rankReveal >= 1,
        enterInitials: normalizeRect(enterRect, width, height),
        nextPlayer: normalizeRect(nextRect, width, height),
        testRun: isTestRun(options.timeScale),
        testRunNote: testRunNoteFor(options.timeScale),
        persistNote: persistNoteFor(options.sink),
        proBucket: selectedBucket,
        proChips: proChips.map((chip) => ({
          bucket: chip.bucket,
          label: chip.label,
          rect: normalizeRect(chip.rect, width, height),
        })),
        proCopy,
        proComingSoon: proCopy === null || !hasProBenchmarkData(proBenchmarks),
      };
    },
  };
}
