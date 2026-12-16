import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const SEED = 4242;

interface CanvasBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

async function canvasBox(page: Page): Promise<CanvasBox> {
  const box = await page.locator('#game').boundingBox();
  if (box === null) {
    throw new Error('Missing canvas bounding box');
  }
  return { x: box.x, y: box.y, width: box.width, height: box.height };
}

async function clickNormalized(page: Page, box: CanvasBox, nx: number, ny: number): Promise<void> {
  await page.mouse.click(box.x + nx * box.width, box.y + ny * box.height);
}

async function clickGridLetter(page: Page, box: CanvasBox, label: string): Promise<void> {
  const point = await page.evaluate((target) => {
    const state = window.__skyshot?.initialsState() ?? null;
    if (state === null) {
      return null;
    }
    const cell = state.cells.find((entry) => entry.label === target);
    if (cell === undefined) {
      return null;
    }
    return { nx: cell.rect.nx + cell.rect.nw / 2, ny: cell.rect.ny + cell.rect.nh / 2 };
  }, label);
  if (point === null) {
    throw new Error(`Initials grid cell missing: ${label}`);
  }
  await clickNormalized(page, box, point.nx, point.ny);
}

async function debugSubmit(page: Page, initials: string, score: number): Promise<void> {
  const result = await page.evaluate(
    async (payload) => {
      const debug = window.__skyshot;
      if (debug?.debugSubmit === undefined) {
        return null;
      }
      return debug.debugSubmit(payload.initials, payload.score);
    },
    { initials, score },
  );
  expect(result).not.toBeNull();
}

async function playFastRunToResults(page: Page, box: CanvasBox): Promise<void> {
  await clickNormalized(page, box, 0.5, 0.5);
  await expect(page.locator('#scene-label')).toHaveText('intro', { timeout: 5000 });
  await expect(page.locator('#scene-label')).toHaveText('drill', { timeout: 8000 });

  for (let hit = 1; hit <= 3; hit += 1) {
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const debug = window.__skyshot;
            if (debug === undefined) {
              return null;
            }
            const target = debug.flickTarget();
            if (debug.drillPhase() !== 'playing' || target === null) {
              return null;
            }
            return { nx: target.nx, ny: target.ny };
          }),
        { timeout: 5000, intervals: [40] },
      )
      .not.toBeNull();
    const target = await page.evaluate(() => {
      const view = window.__skyshot?.flickTarget() ?? null;
      return view === null ? null : { nx: view.nx, ny: view.ny };
    });
    if (target === null) {
      throw new Error('Flick target disappeared');
    }
    await clickNormalized(page, box, target.nx, target.ny);
    await expect
      .poll(() => page.evaluate(() => window.__skyshot?.flickStats()?.hits ?? 0), {
        timeout: 3000,
        intervals: [30],
      })
      .toBeGreaterThanOrEqual(hit);
  }

  await expect(page.locator('#scene-label')).toHaveText('intro', { timeout: 12000 });
  await expect
    .poll(() => page.evaluate(() => window.__skyshot?.reactionPhase() ?? null), {
      timeout: 12000,
      intervals: [40],
    })
    .not.toBeNull();
  await expect
    .poll(() => page.evaluate(() => window.__skyshot?.reactionPhase() ?? null), {
      timeout: 8000,
      intervals: [30],
    })
    .toBe('flash');
  const reactionTarget = await page.evaluate(() => {
    const view = window.__skyshot?.reactionTarget() ?? null;
    return view === null ? null : { nx: view.nx, ny: view.ny };
  });
  if (reactionTarget === null) {
    throw new Error('Reaction target missing during flash');
  }
  await clickNormalized(page, box, reactionTarget.nx, reactionTarget.ny);
  await expect
    .poll(() => page.evaluate(() => window.__skyshot?.reactionStats()?.hits ?? 0), {
      timeout: 3000,
      intervals: [30],
    })
    .toBeGreaterThanOrEqual(1);

  await expect(page.locator('#scene-label')).toHaveText('intro', { timeout: 15000 });
  await expect
    .poll(() => page.evaluate(() => window.__skyshot?.trackTarget() ?? null), {
      timeout: 12000,
      intervals: [40],
    })
    .not.toBeNull();
  const trackStart = await page.evaluate(() => {
    const view = window.__skyshot?.trackTarget() ?? null;
    return view === null ? null : { nx: view.nx, ny: view.ny };
  });
  if (trackStart === null) {
    throw new Error('Track target missing at start');
  }
  await page.mouse.move(box.x + trackStart.nx * box.width, box.y + trackStart.ny * box.height);
  await page.mouse.down();
  for (let i = 0; i < 10; i += 1) {
    const point = await page.evaluate(() => {
      const view = window.__skyshot?.trackTarget() ?? null;
      return view === null ? null : { nx: view.nx, ny: view.ny };
    });
    if (point !== null) {
      await page.mouse.move(box.x + point.nx * box.width, box.y + point.ny * box.height);
    }
    await page.waitForTimeout(25);
  }
  await page.mouse.up();

  await expect(page.locator('#scene-label')).toHaveText('results', { timeout: 15000 });
}

test('live board updates, rejects fast runs and attract shows top 5', async ({ context }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];

  const board = await context.newPage();
  board.on('pageerror', (error) => {
    errors.push(`board: ${error.message}`);
  });
  board.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(`board: ${message.text()}`);
    }
  });
  await board.setViewportSize({ width: 1920, height: 1080 });
  await board.goto('/board/');
  await expect(board.locator('#event-name')).toHaveText('Sky Shot');
  await expect(board.locator('[data-testid="today-column"]')).toContainText('No scores yet today');
  await expect(board.locator('.board-footer')).toHaveText('Play at the booth');

  const game = await context.newPage();
  game.on('pageerror', (error) => {
    errors.push(`game: ${error.message}`);
  });
  game.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(`game: ${message.text()}`);
    }
  });
  await game.setViewportSize({ width: 1920, height: 1080 });
  await game.goto(`/?seed=${SEED}&fast=1`);
  const canvas = game.locator('#game');
  await expect(canvas).toBeVisible();
  const box = await canvasBox(game);
  await expect
    .poll(() => game.evaluate(() => typeof window.__skyshot?.debugSubmit))
    .toBe('function');

  await debugSubmit(game, 'ABC', 1200);
  await expect(board.locator('[data-testid="today-column"] .row')).toHaveCount(1);
  await expect(board.locator('[data-testid="today-column"]')).toContainText('ABC');
  await expect(board.locator('[data-testid="today-column"]')).toContainText('1,200');
  await expect(board.locator('[data-testid="alltime-column"]')).toContainText('ABC');

  await debugSubmit(game, 'ZZZ', 2400);
  await expect
    .poll(() => board.locator('[data-testid="today-column"] .row .initials').allTextContents())
    .toEqual(['ZZZ', 'ABC']);
  await expect
    .poll(() => board.locator('[data-testid="today-column"] .row .score').allTextContents())
    .toEqual(['2,400', '1,200']);
  await expect(board.locator('[data-testid="today-column"] .row').first()).toHaveClass(/leader/);
  await board.screenshot({ path: 'test-results/board-entries.png' });

  await playFastRunToResults(game, box);
  await expect
    .poll(() => game.evaluate(() => window.__skyshot?.resultsView()?.testRunNote ?? null), {
      timeout: 3000,
      intervals: [30],
    })
    .toBe('Test run: not ranked');
  await expect
    .poll(() => game.evaluate(() => window.__skyshot?.resultsView()?.revealed ?? false), {
      timeout: 3000,
      intervals: [30],
    })
    .toBe(true);

  const resultsView = await game.evaluate(() => window.__skyshot?.resultsView() ?? null);
  if (resultsView === null) {
    throw new Error('Results view missing');
  }
  await clickNormalized(
    game,
    box,
    resultsView.enterInitials.nx + resultsView.enterInitials.nw / 2,
    resultsView.enterInitials.ny + resultsView.enterInitials.nh / 2,
  );
  await expect(game.locator('#scene-label')).toHaveText('initials', { timeout: 3000 });
  await clickGridLetter(game, box, 'T');
  await clickGridLetter(game, box, 'S');
  await clickGridLetter(game, box, 'T');
  await expect
    .poll(() => game.evaluate(() => window.__skyshot?.initialsState()?.complete ?? false), {
      timeout: 2000,
      intervals: [30],
    })
    .toBe(true);
  const initialsState = await game.evaluate(() => window.__skyshot?.initialsState() ?? null);
  if (initialsState === null) {
    throw new Error('Initials state missing');
  }
  await clickNormalized(
    game,
    box,
    initialsState.confirm.nx + initialsState.confirm.nw / 2,
    initialsState.confirm.ny + initialsState.confirm.nh / 2,
  );
  await expect
    .poll(() => game.evaluate(() => window.__skyshot?.initialsState()?.banner ?? null), {
      timeout: 3000,
      intervals: [30],
    })
    .toBe('GG! Back to the sky in a moment');
  await expect(board.locator('[data-testid="today-column"] .row')).toHaveCount(2);
  await expect(board.locator('[data-testid="today-column"]')).not.toContainText('TST');

  await expect(game.locator('#scene-label')).toHaveText('attract', { timeout: 6000 });
  await expect
    .poll(() => game.evaluate(() => window.__skyshot?.attractScores() ?? []), {
      timeout: 4000,
      intervals: [50],
    })
    .toEqual([
      { initials: 'ZZZ', score: 2400 },
      { initials: 'ABC', score: 1200 },
    ]);
  await game.screenshot({ path: 'test-results/attract-top5.png' });

  expect(errors).toEqual([]);
});
