import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const BASE_ORIGIN = 'http://127.0.0.1:4173';
const SEED = 7777;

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

test('offline: game and board still work after first load', async ({ context, page }) => {
  test.setTimeout(120_000);
  const requests: string[] = [];
  const recordRequests = (target: Page): void => {
    target.on('request', (request) => {
      requests.push(request.url());
    });
  };
  recordRequests(page);

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`/?seed=${SEED}`);
  await expect(page).toHaveTitle('Sky Shot');
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    if (registration.active === null) {
      throw new Error('Service worker is not active');
    }
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
    timeout: 15_000,
  });

  await context.setOffline(true);

  await page.reload();
  await expect(page).toHaveTitle('Sky Shot');
  await expect(page.locator('#game')).toBeVisible();
  await expect(page.locator('#scene-label')).toHaveText('attract');
  await expect
    .poll(() => page.evaluate(() => typeof window.__skyshot?.debugSubmit))
    .toBe('function');

  await debugSubmit(page, 'OFF', 1500);

  const box = await page.locator('#game').boundingBox();
  if (box === null) {
    throw new Error('Missing canvas bounding box');
  }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('#scene-label')).toHaveText('intro', { timeout: 5000 });

  const board = await context.newPage();
  recordRequests(board);
  await board.setViewportSize({ width: 1920, height: 1080 });
  await board.goto('/board/');
  await expect(board.locator('#event-name')).toHaveText('Sky Shot');
  await expect(board.locator('[data-testid="today-column"]')).toContainText('OFF');
  await expect(board.locator('[data-testid="today-column"]')).toContainText('1,500');
  await board.screenshot({ path: 'test-results/offline-board.png' });

  const externalRequests = requests.filter((url) => !url.startsWith(BASE_ORIGIN));
  expect(externalRequests).toEqual([]);
});
