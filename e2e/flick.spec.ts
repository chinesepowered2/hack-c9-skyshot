import { expect, test } from '@playwright/test';

test('flick drill registers hits, resets streak on miss and reports no errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(error.message);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });

  await page.goto('/?seed=1234');
  const canvas = page.locator('#game');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (box === null) {
    return;
  }

  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('#scene-label')).toHaveText('drill', { timeout: 8000 });

  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const debug = window.__skyshot;
          if (debug === undefined) {
            return null;
          }
          const target = debug.flickTarget();
          return debug.drillPhase() === 'playing' && target !== null
            ? { nx: target.nx, ny: target.ny, r: target.r }
            : null;
        }),
      { timeout: 4000 },
    )
    .not.toBeNull();

  const target = await page.evaluate(() => {
    const debug = window.__skyshot;
    if (debug === undefined) {
      return null;
    }
    const view = debug.flickTarget();
    if (view === null) {
      return null;
    }
    return { nx: view.nx, ny: view.ny, r: view.r };
  });
  expect(target).not.toBeNull();
  if (target === null) {
    return;
  }
  expect(target.r).toBeGreaterThan(0.01);
  expect(target.r).toBeLessThan(0.06);

  await page.mouse.click(box.x + target.nx * box.width, box.y + target.ny * box.height);

  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const stats = window.__skyshot?.flickStats() ?? null;
          return stats === null ? null : {
            hits: stats.hits,
            streak: stats.streak,
            score: stats.score
          };
        }),
      { timeout: 3000 },
    )
    .toEqual({ hits: 1, streak: 1, score: expect.any(Number) });

  const afterHit = await page.evaluate(() => window.__skyshot?.flickStats() ?? null);
  expect(afterHit?.score ?? 0).toBeGreaterThan(0);

  const latency = await page.evaluate(() => window.__skyshot?.inputLatency() ?? null);
  expect(latency).not.toBeNull();
  expect(latency?.avgMs ?? -1).toBeGreaterThanOrEqual(0);
  expect(latency?.p95Ms ?? -1).toBeGreaterThanOrEqual(0);

  await page.mouse.click(box.x + 6, box.y + box.height - 6);

  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const stats = window.__skyshot?.flickStats() ?? null;
          return stats === null ? null : { misses: stats.misses, streak: stats.streak };
        }),
      { timeout: 3000 },
    )
    .toEqual({ misses: 1, streak: 0 });

  expect(errors).toEqual([]);
});
