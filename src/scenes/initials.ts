import { isReducedMotion } from '../engine/motion';
import type { Scene, SceneMachine } from '../engine/scenes';
import { createRunState } from '../engine/scenes';
import { createIdleTimer } from '../game/idle';
import type { InitialsPickerState } from '../game/initials';
import {
  BACKSPACE_LABEL,
  backspaceInitials,
  createInitialsPickerState,
  INITIALS_ALPHABET,
  INITIALS_GRID_LABELS,
  INITIALS_LENGTH,
  initialsText,
  isInitialsComplete,
  pickInitialsLetter,
  selectInitialsSlot,
} from '../game/initials';
import type { ScoreSink } from '../game/leaderboard';
import { buildScoreEntry, saveBannerText, sinkPersists } from '../game/leaderboard';
import { isBlockedInitials } from '../game/profanity';
import type { ResultsSummary } from '../game/scoring';
import { summarizeRun } from '../game/scoring';
import type { NormalizedRect, PixelRect } from '../game/view';
import { containsPoint, makeRect, normalizeRect } from '../game/view';
import { drawActionButton, SKY_ACCENT, SKY_MUTED, SKY_PANEL_STROKE, SKY_WHITE } from './chrome';
import { font } from './draw';
import { createSkyBackdrop } from './sky';

export const INITIALS_IDLE_SECONDS = 15;
export const SHAKE_DURATION_SECONDS = 0.35;
export const SAVED_HOLD_SECONDS = 3.5;
export const INITIALS_CONFIRM_LABEL = 'CONFIRM';
export const BLOCKED_NOTICE = 'TRY ANOTHER';
export const GRID_CLOSED_HINT = 'CLICK A SLOT TO EDIT';

export type InitialsSubmitState = 'idle' | 'sending' | 'saved';

export interface InitialsSceneOptions {
  readonly sink: ScoreSink;
  readonly timeScale?: number;
}

export interface InitialsGridCellView {
  readonly label: string;
  readonly rect: NormalizedRect;
}

export interface InitialsDebugView {
  readonly letters: string;
  readonly activeSlot: number;
  readonly complete: boolean;
  readonly gridOpen: boolean;
  readonly submitState: InitialsSubmitState;
  readonly banner: string | null;
  readonly confirm: NormalizedRect;
  readonly slots: readonly NormalizedRect[];
  readonly cells: readonly InitialsGridCellView[];
}

export interface InitialsSceneHandle {
  readonly scene: Scene;
  debugView(): InitialsDebugView | null;
}

function emptySummary(): ResultsSummary {
  return summarizeRun(createRunState(0));
}

export function createInitialsScene(
  context: CanvasRenderingContext2D,
  options: InitialsSceneOptions,
): InitialsSceneHandle {
  const backdrop = createSkyBackdrop(context);
  const idle = createIdleTimer();
  let machineRef: SceneMachine | null = null;
  let active = false;
  let sessionId = 0;
  let width = 0;
  let height = 0;
  let picker: InitialsPickerState = createInitialsPickerState();
  let summary: ResultsSummary = emptySummary();
  let shakeRemaining = 0;
  let notice = '';
  let noticeRemaining = 0;
  let submitState: InitialsSubmitState = 'idle';
  let banner = '';
  let savedHoldRemaining = 0;

  let titleFont = '';
  let slotFont = '';
  let letterFont = '';
  let deleteFont = '';
  let confirmFont = '';
  let statusFont = '';
  let hintFont = '';
  let panelRadius = 0;

  let slotRects: PixelRect[] = [];
  let cellRects: PixelRect[] = [];
  let confirmRect: PixelRect = makeRect(0, 0, 0, 0);

  function resetSession(): void {
    picker = createInitialsPickerState();
    summary = emptySummary();
    shakeRemaining = 0;
    notice = '';
    noticeRemaining = 0;
    submitState = 'idle';
    banner = '';
    savedHoldRemaining = 0;
  }

  function clearFeedback(): void {
    notice = '';
    noticeRemaining = 0;
    shakeRemaining = 0;
  }

  function showBlocked(): void {
    notice = BLOCKED_NOTICE;
    noticeRemaining = 1.1;
    shakeRemaining = SHAKE_DURATION_SECONDS;
  }

  function canConfirm(): boolean {
    return isInitialsComplete(picker) && submitState === 'idle';
  }

  function submitInitials(): void {
    if (!canConfirm() || machineRef === null) {
      return;
    }
    const initials = initialsText(picker);
    if (isBlockedInitials(initials)) {
      showBlocked();
      return;
    }
    submitState = 'sending';
    clearFeedback();
    const token = sessionId;
    const entry = buildScoreEntry(summary, initials, new Date());
    const context = options.timeScale === undefined ? undefined : { timeScale: options.timeScale };
    void options.sink
      .submit(entry, context)
      .then((rankToday) => {
        if (token !== sessionId || !active) {
          return;
        }
        submitState = 'saved';
        banner = saveBannerText(rankToday, sinkPersists(options.sink));
        savedHoldRemaining = SAVED_HOLD_SECONDS;
        idle.reset();
      })
      .catch(() => {
        if (token !== sessionId || !active) {
          return;
        }
        submitState = 'idle';
        notice = 'SAVE FAILED, TRY AGAIN';
        noticeRemaining = 1.5;
      });
  }

  const scene: Scene = {
    id: 'initials',
    enter(machine) {
      machineRef = machine;
      active = true;
      sessionId += 1;
      idle.reset();
      resetSession();
      const run = machine.run();
      summary = summarizeRun(run ?? createRunState(0));
    },
    exit() {
      machineRef = null;
      active = false;
      sessionId += 1;
      idle.reset();
      resetSession();
    },
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      backdrop.resize(width, height);
      if (width <= 0 || height <= 0) {
        return;
      }
      titleFont = font(800, height * 0.06);
      slotFont = font(800, height * 0.09);
      letterFont = font(700, height * 0.038);
      deleteFont = font(700, height * 0.032);
      confirmFont = font(700, height * 0.032);
      statusFont = font(700, height * 0.03);
      hintFont = font(600, height * 0.026);
      panelRadius = Math.min(width, height) * 0.018;

      const slotW = width * 0.095;
      const slotH = height * 0.115;
      const slotGap = width * 0.02;
      const slotTotalW = INITIALS_LENGTH * slotW + (INITIALS_LENGTH - 1) * slotGap;
      const slotStartX = (width - slotTotalW) / 2;
      const slotY = height * 0.145;
      slotRects = [];
      for (let i = 0; i < INITIALS_LENGTH; i += 1) {
        slotRects.push(makeRect(slotStartX + i * (slotW + slotGap), slotY, slotW, slotH));
      }

      const cols = 7;
      const cellW = width * 0.075;
      const cellH = height * 0.09;
      const gapX = width * 0.009;
      const gapY = height * 0.012;
      const gridTotalW = cols * cellW + (cols - 1) * gapX;
      const gridStartX = (width - gridTotalW) / 2;
      const gridStartY = height * 0.33;
      cellRects = [];
      for (let i = 0; i < INITIALS_GRID_LABELS.length; i += 1) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        cellRects.push(
          makeRect(
            gridStartX + col * (cellW + gapX),
            gridStartY + row * (cellH + gapY),
            cellW,
            cellH,
          ),
        );
      }

      confirmRect = makeRect(width * 0.3, height * 0.825, width * 0.4, height * 0.085);
    },
    update(dtSeconds) {
      if (!active) {
        return;
      }
      idle.update(dtSeconds);
      if (shakeRemaining > 0) {
        shakeRemaining = Math.max(0, shakeRemaining - dtSeconds);
      }
      if (noticeRemaining > 0) {
        noticeRemaining -= dtSeconds;
        if (noticeRemaining <= 0) {
          noticeRemaining = 0;
          notice = '';
        }
      }
      if (submitState === 'saved') {
        savedHoldRemaining = Math.max(0, savedHoldRemaining - dtSeconds);
        if (savedHoldRemaining <= 0 && machineRef !== null) {
          machineRef.transition('attract');
          return;
        }
      }
      if (idle.expired(INITIALS_IDLE_SECONDS) && machineRef !== null) {
        machineRef.transition('attract');
      }
    },
    render(ctx) {
      if (!active || width <= 0 || height <= 0) {
        return;
      }
      backdrop.paint(ctx);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = titleFont;
      ctx.fillStyle = SKY_WHITE;
      ctx.shadowColor = 'rgba(125, 211, 252, 0.8)';
      ctx.shadowBlur = height * 0.025;
      ctx.fillText('ENTER INITIALS', width / 2, height * 0.07);
      ctx.shadowBlur = 0;

      const shakeOffset =
        shakeRemaining > 0 && !isReducedMotion()
          ? Math.sin((SHAKE_DURATION_SECONDS - shakeRemaining) * 70) *
          width *
          0.012 *
          (shakeRemaining / SHAKE_DURATION_SECONDS)
          : 0;

      ctx.save();
      ctx.translate(shakeOffset, 0);
      for (let i = 0; i < slotRects.length; i += 1) {
        const rect = slotRects[i];
        if (rect === undefined) {
          continue;
        }
        const isActive = i === picker.activeSlot;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(rect.x, rect.y, rect.w, rect.h, panelRadius);
        ctx.fillStyle = 'rgba(4, 18, 43, 0.62)';
        ctx.fill();
        ctx.lineWidth = isActive ? 4 : 2;
        ctx.strokeStyle = isActive ? SKY_ACCENT : SKY_PANEL_STROKE;
        if (isActive) {
          ctx.shadowColor = 'rgba(125, 211, 252, 0.85)';
          ctx.shadowBlur = height * 0.02;
        }
        ctx.stroke();
        ctx.restore();

        const letter = picker.letters[i] ?? null;
        if (letter !== null) {
          ctx.font = slotFont;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = SKY_WHITE;
          ctx.fillText(letter, rect.x + rect.w / 2, rect.y + rect.h / 2);
        } else {
          ctx.strokeStyle = 'rgba(230, 242, 255, 0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(rect.x + rect.w * 0.28, rect.y + rect.h * 0.72);
          ctx.lineTo(rect.x + rect.w * 0.72, rect.y + rect.h * 0.72);
          ctx.stroke();
        }
      }

      if (picker.gridOpen) {
        for (let i = 0; i < cellRects.length; i += 1) {
          const label = INITIALS_GRID_LABELS[i];
          const rect = cellRects[i];
          if (label === undefined || rect === undefined) {
            continue;
          }
          const isDelete = label === BACKSPACE_LABEL;
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(rect.x, rect.y, rect.w, rect.h, panelRadius);
          ctx.fillStyle = isDelete ? 'rgba(4, 18, 43, 0.82)' : 'rgba(4, 18, 43, 0.56)';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = isDelete ? SKY_ACCENT : SKY_PANEL_STROKE;
          ctx.stroke();
          ctx.font = isDelete ? deleteFont : letterFont;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = isDelete ? SKY_ACCENT : SKY_WHITE;
          ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
          ctx.restore();
        }
      } else {
        ctx.font = hintFont;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = SKY_MUTED;
        ctx.fillText(GRID_CLOSED_HINT, width / 2, height * 0.53);
      }
      ctx.restore();

      const statusY = height * 0.785;
      if (banner.length > 0) {
        ctx.font = statusFont;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = SKY_ACCENT;
        ctx.shadowColor = 'rgba(125, 211, 252, 0.8)';
        ctx.shadowBlur = height * 0.02;
        ctx.fillText(banner, width / 2, statusY);
        ctx.shadowBlur = 0;
      } else if (notice.length > 0) {
        ctx.font = statusFont;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fca5a5';
        ctx.fillText(notice, width / 2 + shakeOffset, statusY);
      }

      const enabled = canConfirm();
      drawActionButton(
        ctx,
        confirmRect,
        INITIALS_CONFIRM_LABEL,
        enabled ? 'primary' : 'disabled',
        confirmFont,
        panelRadius,
      );
    },
    pointerDown(point) {
      idle.reset();
      if (!active || machineRef === null) {
        return;
      }
      if (submitState !== 'idle') {
        return;
      }
      for (let i = 0; i < slotRects.length; i += 1) {
        const rect = slotRects[i];
        if (rect !== undefined && containsPoint(rect, point.x, point.y)) {
          picker = selectInitialsSlot(picker, i);
          clearFeedback();
          return;
        }
      }
      if (picker.gridOpen) {
        for (let i = 0; i < cellRects.length; i += 1) {
          const rect = cellRects[i];
          const label = INITIALS_GRID_LABELS[i];
          if (rect === undefined || label === undefined) {
            continue;
          }
          if (!containsPoint(rect, point.x, point.y)) {
            continue;
          }
          clearFeedback();
          if (label === BACKSPACE_LABEL) {
            picker = backspaceInitials(picker);
          } else if (INITIALS_ALPHABET.includes(label)) {
            picker = pickInitialsLetter(picker, label);
          }
          return;
        }
      }
      if (containsPoint(confirmRect, point.x, point.y)) {
        submitInitials();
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
      const slots: NormalizedRect[] = [];
      for (const rect of slotRects) {
        slots.push(normalizeRect(rect, width, height));
      }
      const cells: InitialsGridCellView[] = [];
      for (let i = 0; i < cellRects.length; i += 1) {
        const rect = cellRects[i];
        const label = INITIALS_GRID_LABELS[i];
        if (rect !== undefined && label !== undefined) {
          cells.push({ label, rect: normalizeRect(rect, width, height) });
        }
      }
      return {
        letters: initialsText(picker),
        activeSlot: picker.activeSlot,
        complete: isInitialsComplete(picker),
        gridOpen: picker.gridOpen,
        submitState,
        banner: banner.length > 0 ? banner : null,
        confirm: normalizeRect(confirmRect, width, height),
        slots,
        cells,
      };
    },
  };
}
