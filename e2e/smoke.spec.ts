import { expect, test } from '@playwright/test';

test('page loads, canvas is visible and a click starts a run', async ({ page }) => {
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
  await expect(page).toHaveTitle('Sky Shot');

  const canvas = page.locator('#game');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (box !== null) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }

  await expect(page.locator('#scene-label')).toHaveText('intro');
  await expect(page.locator('#scene-label')).toHaveText('drill', { timeout: 8000 });

  const seed = await page.evaluate(() => window.__skyshot?.seed() ?? null);
  expect(seed).toBe(1234);

  const scene = await page.evaluate(() => window.__skyshot?.scene() ?? null);
  expect(scene).toBe('drill');

  const stats = await page.evaluate(() => window.__skyshot?.frameStats() ?? null);
  expect(stats?.count ?? 0).toBeGreaterThan(0);
  expect(stats?.fps ?? 0).toBeGreaterThan(0);

  expect(errors).toEqual([]);
});
