import { createRng } from '../engine/rng';
import type { Scene, SceneMachine } from '../engine/scenes';
import type { PixelRect } from '../game/view';
import { makeRect } from '../game/view';
import { drawPanel, SKY_ACCENT, SKY_WHITE } from './chrome';
import { font } from './draw';
import { createSkyBackdrop } from './sky';

const CLOUD_COUNT = 9;
const BLOBS_PER_CLOUD = 5;
const TAU = Math.PI * 2;
const AMBIENT_SEED = 0x5c1a7;
const CHIP_TEXT = 'Beat the Pro';
const ATTRACT_TOP_LIMIT = 5;
const TOP_HEADER_TEXT = "TODAY'S TOP 5";

export interface AttractScoreRow {
  readonly initials: string;
  readonly score: number;
}

export interface AttractSceneOptions {
  readonly loadTodayTop?: (limit: number) => Promise<readonly AttractScoreRow[]>;
  readonly subscribeScores?: (listener: () => void) => () => void;
}

export interface AttractDebugView {
  readonly topScores: readonly AttractScoreRow[];
}

export interface AttractSceneHandle {
  readonly scene: Scene;
  debugView(): AttractDebugView;
}

interface CloudBlob {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly radiusX: number;
  readonly radiusY: number;
}

interface Cloud {
  readonly startX: number;
  readonly y: number;
  readonly speed: number;
  readonly scale: number;
  readonly alpha: number;
  readonly blobs: readonly CloudBlob[];
  x: number;
}

function createClouds(): Cloud[] {
  const rng = createRng(AMBIENT_SEED);
  const clouds: Cloud[] = [];
  for (let i = 0; i < CLOUD_COUNT; i += 1) {
    const blobs: CloudBlob[] = [];
    for (let b = 0; b < BLOBS_PER_CLOUD; b += 1) {
      blobs.push({
        offsetX: rng.range(-0.09, 0.09),
        offsetY: rng.range(-0.025, 0.025),
        radiusX: rng.range(0.045, 0.085),
        radiusY: rng.range(0.022, 0.04),
      });
    }
    const startX = rng.range(-0.1, 1.1);
    clouds.push({
      startX,
      y: rng.range(0.12, 0.72),
      speed: rng.range(0.008, 0.026),
      scale: rng.range(0.7, 1.35),
      alpha: rng.range(0.16, 0.34),
      blobs,
      x: startX,
    });
  }
  return clouds;
}

export function createAttractScene(
  context: CanvasRenderingContext2D,
  options: AttractSceneOptions = {},
): AttractSceneHandle {
  const backdrop = createSkyBackdrop(context);
  const clouds = createClouds();
  let machineRef: SceneMachine | null = null;
  let active = false;
  let time = 0;
  let width = 0;
  let height = 0;
  let titleFont = '';
  let pulseFont = '';
  let chipFont = '';
  let scoreHeaderFont = '';
  let scoreRowFont = '';
  let chipX = 0;
  let chipY = 0;
  let chipWidth = 0;
  let chipHeight = 0;
  let chipTextX = 0;
  let chipTextY = 0;
  let scorePanelRect: PixelRect = makeRect(0, 0, 0, 0);
  let topScores: readonly AttractScoreRow[] = [];
  let scoreToken = 0;
  let unsubscribe: (() => void) | null = null;

  const resetClouds = (): void => {
    for (const cloud of clouds) {
      cloud.x = cloud.startX;
    }
  };

  const refreshScores = (token: number): void => {
    if (options.loadTodayTop === undefined) {
      return;
    }
    void options
      .loadTodayTop(ATTRACT_TOP_LIMIT)
      .then((rows) => {
        if (!active || token !== scoreToken) {
          return;
        }
        topScores = rows.slice(0, ATTRACT_TOP_LIMIT);
      })
      .catch(() => {
        return;
      });
  };

  const drawClouds = (ctx: CanvasRenderingContext2D): void => {
    ctx.fillStyle = '#ffffff';
    for (const cloud of clouds) {
      ctx.globalAlpha = cloud.alpha;
      const centerX = cloud.x * width;
      const centerY = cloud.y * height;
      const scale = cloud.scale * height;
      ctx.beginPath();
      for (const blob of cloud.blobs) {
        const blobX = centerX + blob.offsetX * scale;
        const blobY = centerY + blob.offsetY * scale;
        const radiusX = blob.radiusX * scale;
        const radiusY = blob.radiusY * scale;
        ctx.moveTo(blobX + radiusX, blobY);
        ctx.ellipse(blobX, blobY, radiusX, radiusY, 0, 0, TAU);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  const drawModeChip = (ctx: CanvasRenderingContext2D): void => {
    ctx.fillStyle = 'rgba(4, 18, 43, 0.55)';
    ctx.beginPath();
    ctx.roundRect(chipX, chipY, chipWidth, chipHeight, chipHeight / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(207, 230, 255, 0.6)';
    ctx.lineWidth = Math.max(1, height * 0.003);
    ctx.stroke();
    ctx.font = chipFont;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e6f2ff';
    ctx.fillText(CHIP_TEXT, chipTextX, chipTextY);
  };

  const drawTopScores = (ctx: CanvasRenderingContext2D): void => {
    if (topScores.length === 0) {
      return;
    }
    drawPanel(ctx, scorePanelRect, Math.min(width, height) * 0.02);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = scoreHeaderFont;
    ctx.fillStyle = SKY_ACCENT;
    ctx.fillText(TOP_HEADER_TEXT, width / 2, scorePanelRect.y + scorePanelRect.h * 0.13);

    const rankX = width / 2 - scorePanelRect.w * 0.27;
    const initialsX = width / 2 - scorePanelRect.w * 0.02;
    const scoreX = width / 2 + scorePanelRect.w * 0.34;
    ctx.font = scoreRowFont;
    for (let i = 0; i < topScores.length; i += 1) {
      const row = topScores[i];
      if (row === undefined) {
        continue;
      }
      const rowY = scorePanelRect.y + scorePanelRect.h * (0.28 + i * 0.145);
      ctx.fillStyle = i === 0 ? SKY_ACCENT : SKY_WHITE;
      ctx.textAlign = 'left';
      ctx.fillText(String(i + 1), rankX, rowY);
      ctx.textAlign = 'center';
      ctx.fillText(row.initials, initialsX, rowY);
      ctx.textAlign = 'right';
      ctx.fillText(row.score.toLocaleString('en-US'), scoreX, rowY);
    }
  };

  const scene: Scene = {
    id: 'attract',
    enter(machine) {
      machineRef = machine;
      active = true;
      time = 0;
      resetClouds();
      topScores = [];
      scoreToken += 1;
      const token = scoreToken;
      if (unsubscribe !== null) {
        unsubscribe();
        unsubscribe = null;
      }
      unsubscribe =
        options.subscribeScores?.(() => {
          if (active) {
            refreshScores(scoreToken);
          }
        }) ?? null;
      refreshScores(token);
    },
    exit() {
      machineRef = null;
      active = false;
      time = 0;
      scoreToken += 1;
      topScores = [];
      if (unsubscribe !== null) {
        unsubscribe();
        unsubscribe = null;
      }
    },
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      backdrop.resize(width, height);
      if (width <= 0 || height <= 0) {
        return;
      }
      titleFont = font(800, height * 0.15);
      pulseFont = font(700, height * 0.045);
      chipFont = font(600, height * 0.026);
      scoreHeaderFont = font(700, height * 0.022);
      scoreRowFont = font(700, height * 0.034);
      context.save();
      context.font = chipFont;
      const textWidth = context.measureText(CHIP_TEXT).width;
      context.restore();
      const padX = height * 0.022;
      chipHeight = height * 0.055;
      chipWidth = textWidth + padX * 2;
      chipX = width - chipWidth - height * 0.03;
      chipY = height * 0.04;
      chipTextX = chipX + padX;
      chipTextY = chipY + chipHeight / 2 + 1;
      scorePanelRect = makeRect(width * 0.26, height * 0.405, width * 0.48, height * 0.31);
    },
    update(dtSeconds) {
      time += dtSeconds;
      for (const cloud of clouds) {
        cloud.x += cloud.speed * dtSeconds;
        if (cloud.x > 1.15) {
          cloud.x -= 1.3;
        }
      }
    },
    render(ctx) {
      if (width <= 0 || height <= 0) {
        return;
      }
      backdrop.paint(ctx);
      drawClouds(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = titleFont;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(125, 211, 252, 0.85)';
      ctx.shadowBlur = height * 0.04;
      ctx.fillText('SKY SHOT', width / 2, height * 0.3);
      ctx.shadowBlur = 0;
      drawTopScores(ctx);
      ctx.font = pulseFont;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e6f2ff';
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 3);
      ctx.fillText('CLICK TO PLAY', width / 2, height * 0.83);
      ctx.globalAlpha = 1;
      drawModeChip(ctx);
    },
    pointerDown() {
      if (machineRef !== null) {
        machineRef.transition('intro');
      }
    },
  };

  return {
    scene,
    debugView() {
      return { topScores: [...topScores] };
    },
  };
}
