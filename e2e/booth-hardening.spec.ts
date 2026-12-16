import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const SEED = 2468;

async function startRun(page: Page): Promise<void> {
  const box = await page.locator('#game').boundingBox();
  if (box === null) {
    throw new Error('Missing canvas bounding box');
  }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('#scene-label')).toHaveText('intro', { timeout: 5000 });
  await expect(page.locator('#scene-label')).toHaveText('drill', { timeout: 8000 });
}

async function frameCount(page: Page): Promise<number> {
  return page.evaluate(() => window.__skyshot?.frameStats().count ?? 0);
}

test('blur pauses a run and a long blur returns to attract', async ({ page }) => {
  await page.goto(`/?seed=${SEED}`);
  await startRun(page);

  await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
  });
  await page.waitForTimeout(150);
  const pausedFirst = await frameCount(page);
  await page.waitForTimeout(300);
  const pausedSecond = await frameCount(page);
  expect(pausedSecond).toBe(pausedFirst);
  await expect(page.locator('#scene-label')).toHaveText('drill');

  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
  });
  await page.waitForTimeout(300);
  expect(await frameCount(page)).toBeGreaterThan(pausedSecond);
  await expect(page.locator('#scene-label')).toHaveText('drill');

  await page.evaluate(() => {
    const originalNow = performance.now.bind(performance);
    window.dispatchEvent(new Event('blur'));
    Object.defineProperty(performance, 'now', {
      configurable: true,
      value: () => originalNow() + 31_000,
    });
    window.dispatchEvent(new Event('focus'));
  });
  await expect(page.locator('#scene-label')).toHaveText('attract', { timeout: 2000 });
});

test('runtime error boundary recovers to attract', async ({ page }) => {
  await page.goto(`/?seed=${SEED}`);
  await startRun(page);

  await page.evaluate(() => {
    window.__skyshot?.debugError?.('injected failure');
  });
  await expect(page.locator('#scene-label')).toHaveText('attract', { timeout: 3000 });
  const scene = await page.evaluate(() => window.__skyshot?.scene() ?? null);
  expect(scene).toBe('attract');
});

test('fullscreen affordance, context menu and selection guards', async ({ page }) => {
  await page.goto(`/?seed=${SEED}`);
  const fullscreen = page.locator('#fullscreen-button');
  await expect(fullscreen).toBeVisible();
  await expect(fullscreen).toHaveText('Fullscreen (F11)');

  const prevented = await page.evaluate(() => {
    const contextMenu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    document.body.dispatchEvent(contextMenu);
    const selectStart = new Event('selectstart', { bubbles: true, cancelable: true });
    document.body.dispatchEvent(selectStart);
    return { contextMenu: contextMenu.defaultPrevented, selectStart: selectStart.defaultPrevented };
  });
  expect(prevented).toEqual({ contextMenu: true, selectStart: true });

  const box = await page.locator('#game').boundingBox();
  if (box === null) {
    throw new Error('Missing canvas bounding box');
  }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('#scene-label')).toHaveText('intro', { timeout: 5000 });
  await expect(fullscreen).toBeHidden();
});
