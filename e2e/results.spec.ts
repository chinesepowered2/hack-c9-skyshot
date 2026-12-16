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

test('results -> initials -> confirm -> attract', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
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
  await expect
    .poll(() => page.evaluate(() => window.__skyshot?.resultsView()?.revealed ?? false), {
      timeout: 3000,
      intervals: [30],
    })
    .toBe(true);

  const summary = await page.evaluate(() => window.__skyshot?.resultsSummary() ?? null);
  expect(summary).not.toBeNull();
  expect(summary?.totalScore ?? 0).toBeGreaterThan(0);
  expect(summary?.rankTitle ?? '').toMatch(/^(Haze|Mist|Cirrus|Stratus|Cumulus|Nimbus|Storm|Tempest|Cloud 9)$/);
  await page.screenshot({ path: 'test-results/results-rank.png' });

  const resultsView = await page.evaluate(() => window.__skyshot?.resultsView() ?? null);
  if (resultsView === null) {
    throw new Error('Results view missing');
  }
  expect(resultsView.proComingSoon).toBe(false);
  expect(resultsView.proBucket).toBe('americas');
  expect(resultsView.proCopy?.headline ?? '').toContain('53%');
  expect(resultsView.proCopy?.detail ?? '').toContain('0.27 s');
  expect(resultsView.proCopy?.tradeLine ?? '').toContain('24% of pro kills get traded');
  expect(resultsView.proCopy?.tradeLine ?? '').toContain('usually within 1.4 s');
  expect(resultsView.proCopy?.reactionLine ?? '').toContain('Your typical reaction click');
  expect(resultsView.proCopy?.note ?? '').toContain('Duel time is not reaction time');
  expect(JSON.stringify(resultsView.proCopy ?? {}).toLowerCase()).not.toContain('coming soon');
  await page.screenshot({ path: 'test-results/results-pro-americas.png' });

  const c9Chip = resultsView.proChips.find((chip) => chip.bucket === 'c9');
  if (c9Chip === undefined) {
    throw new Error('Cloud9 chip missing');
  }
  await clickNormalized(
    page,
    box,
    c9Chip.rect.nx + c9Chip.rect.nw / 2,
    c9Chip.rect.ny + c9Chip.rect.nh / 2,
  );
  await expect
    .poll(() => page.evaluate(() => window.__skyshot?.resultsView()?.proBucket ?? null), {
      timeout: 2000,
      intervals: [30],
    })
    .toBe('c9');
  const c9View = await page.evaluate(() => window.__skyshot?.resultsView() ?? null);
  if (c9View === null) {
    throw new Error('Cloud9 results view missing');
  }
  expect(c9View.proCopy?.headline ?? '').toContain('51%');
  expect(c9View.proCopy?.detail ?? '').toContain('0.27 s');
  expect(c9View.proCopy?.tradeLine ?? '').toContain('25% of pro kills get traded');
  expect(c9View.proCopy?.tradeLine ?? '').toContain('usually within 1.3 s');
  await page.screenshot({ path: 'test-results/results-pro-c9.png' });
  await expect(page.locator('#scene-label')).toHaveText('results');
  await clickNormalized(
    page,
    box,
    c9View.enterInitials.nx + c9View.enterInitials.nw / 2,
    c9View.enterInitials.ny + c9View.enterInitials.nh / 2,
  );

  await expect(page.locator('#scene-label')).toHaveText('initials', { timeout: 3000 });
  await expect
    .poll(() => page.evaluate(() => window.__skyshot?.initialsState()?.letters ?? null), {
      timeout: 2000,
      intervals: [30],
    })
    .toBe('');

  await clickGridLetter(page, box, 'S');
  await clickGridLetter(page, box, 'K');
  await expect
    .poll(() => page.evaluate(() => window.__skyshot?.initialsState()?.letters ?? null), {
      timeout: 2000,
      intervals: [30],
    })
    .toBe('SK');
  await page.screenshot({ path: 'test-results/initials-grid.png' });

  await clickGridLetter(page, box, 'Y');
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const state = window.__skyshot?.initialsState() ?? null;
          return state === null ? null : { letters: state.letters, complete: state.complete };
        }),
      { timeout: 2000, intervals: [30] },
    )
    .toEqual({ letters: 'SKY', complete: true });

  const initialsState = await page.evaluate(() => window.__skyshot?.initialsState() ?? null);
  if (initialsState === null) {
    throw new Error('Initials state missing');
  }
  await clickNormalized(
    page,
    box,
    initialsState.confirm.nx + initialsState.confirm.nw / 2,
    initialsState.confirm.ny + initialsState.confirm.nh / 2,
  );

  await expect
    .poll(() => page.evaluate(() => window.__skyshot?.initialsState()?.banner ?? null), {
      timeout: 3000,
      intervals: [30],
    })
    .toBe('GG! Back to the sky in a moment');

  await expect(page.locator('#scene-label')).toHaveText('attract', { timeout: 6000 });
  await page.waitForTimeout(100);
  await page.screenshot({ path: 'test-results/attract-pro-chip.png' });
  const frameStats = await page.evaluate(() => window.__skyshot?.frameStats() ?? null);
  console.log(`[results-e2e] fps=${frameStats?.fps ?? 0}`);
  expect(frameStats?.fps ?? 0).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
