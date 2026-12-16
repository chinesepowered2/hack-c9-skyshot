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

test('full run: flick, reaction, track, results with fast mode seam', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(error.message);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });

  await page.goto(`/?seed=${SEED}&fast=1`);
  const canvas = page.locator('#game');
  await expect(canvas).toBeVisible();
  const box = await canvasBox(page);
  expect(await page.evaluate(() => window.__skyshot?.timeScale() ?? 0)).toBeGreaterThan(1);

  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('#scene-label')).toHaveText('intro', { timeout: 5000 });
  await expect(page.locator('#scene-label')).toHaveText('drill', { timeout: 8000 });

  // Flick: land three hits using the debug target seam.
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
    await page.mouse.click(box.x + target.nx * box.width, box.y + target.ny * box.height);
    await expect
      .poll(
        () => page.evaluate(() => window.__skyshot?.flickStats()?.hits ?? 0),
        { timeout: 3000, intervals: [30] },
      )
      .toBeGreaterThanOrEqual(hit);
  }

  // Flick summary then Reaction intro.
  await expect(page.locator('#scene-label')).toHaveText('intro', { timeout: 12000 });
  await expect
    .poll(
      () => page.evaluate(() => window.__skyshot?.reactionPhase() ?? null),
      { timeout: 12000, intervals: [40] },
    )
    .not.toBeNull();

  // Reaction: wait for one flash and click it.
  await expect
    .poll(
      () => page.evaluate(() => window.__skyshot?.reactionPhase() ?? null),
      { timeout: 8000, intervals: [30] },
    )
    .toBe('flash');
  const reactionTarget = await page.evaluate(() => {
    const view = window.__skyshot?.reactionTarget() ?? null;
    return view === null ? null : { nx: view.nx, ny: view.ny };
  });
  if (reactionTarget === null) {
    throw new Error('Reaction target missing during flash');
  }
  await page.mouse.click(
    box.x + reactionTarget.nx * box.width,
    box.y + reactionTarget.ny * box.height,
  );
  await expect
    .poll(
      () => page.evaluate(() => window.__skyshot?.reactionStats()?.hits ?? 0),
      { timeout: 3000, intervals: [30] },
    )
    .toBeGreaterThanOrEqual(1);
  const reactionStats = await page.evaluate(() => window.__skyshot?.reactionStats() ?? null);
  expect(reactionStats).not.toBeNull();
  expect(reactionStats?.reactionMs.length ?? 0).toBeGreaterThanOrEqual(1);
  expect(reactionStats?.bestReactionMs ?? -1).toBeGreaterThanOrEqual(0);

  // Reaction intro then Track.
  await expect(page.locator('#scene-label')).toHaveText('intro', { timeout: 15000 });
  await expect
    .poll(
      () => page.evaluate(() => window.__skyshot?.trackTarget() ?? null),
      { timeout: 12000, intervals: [40] },
    )
    .not.toBeNull();

  // Track: hold on the orb while following it for a short stretch.
  const trackStart = await page.evaluate(() => {
    const view = window.__skyshot?.trackTarget() ?? null;
    return view === null ? null : { nx: view.nx, ny: view.ny };
  });
  if (trackStart === null) {
    throw new Error('Track target missing at start');
  }
  await page.mouse.move(box.x + trackStart.nx * box.width, box.y + trackStart.ny * box.height);
  await page.mouse.down();
  for (let i = 0; i < 14; i += 1) {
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
  const trackStats = await page.evaluate(() => window.__skyshot?.trackStats() ?? null);
  expect(trackStats).not.toBeNull();
  expect(trackStats?.totalHeldMs ?? 0).toBeGreaterThan(0);
  expect(trackStats?.onTargetMs ?? 0).toBeGreaterThan(0);
  expect(trackStats?.score ?? 0).toBeGreaterThan(0);

  // Track ends straight into results.
  await expect(page.locator('#scene-label')).toHaveText('results', { timeout: 15000 });
  expect(await page.evaluate(() => window.__skyshot?.seed() ?? null)).toBe(SEED);
  expect(errors).toEqual([]);
});
