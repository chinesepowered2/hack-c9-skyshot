import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const SEED = 4321;
const PIN = ['2', '4', '6', '8'];
const WRONG_PIN = ['1', '1', '1', '1'];

async function holdOperatorCorner(page: Page): Promise<void> {
  await page.mouse.move(24, 24);
  await page.mouse.down();
  await expect(page.locator('[data-testid="operator-hold"]')).toHaveClass(/holding/);
  await page.waitForTimeout(3300);
  await page.mouse.up();
  await expect(page.locator('[data-testid="operator-overlay"]')).toBeVisible();
}

async function tapPin(page: Page, digits: readonly string[]): Promise<void> {
  for (const digit of digits) {
    await page.locator(`[data-testid="operator-key-${digit}"]`).click();
  }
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

test('operator panel: hold, PIN, board actions, event name, sound persistence', async ({
  context,
}) => {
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
  await game.goto(`/?seed=${SEED}`);
  await expect(game.locator('#scene-label')).toHaveText('attract');
  await expect
    .poll(() => game.evaluate(() => typeof window.__skyshot?.debugSubmit))
    .toBe('function');

  await debugSubmit(game, 'ABC', 1200);
  await debugSubmit(game, 'ZZZ', 2400);
  await expect(board.locator('[data-testid="today-column"] .row')).toHaveCount(2);

  await game.mouse.move(24, 24);
  await game.mouse.down();
  await expect(game.locator('[data-testid="operator-hold"]')).toHaveClass(/holding/);
  await game.waitForTimeout(600);
  await game.mouse.move(240, 240);
  await game.mouse.up();
  await game.waitForTimeout(1200);
  await expect(game.locator('[data-testid="operator-overlay"]')).toBeHidden();

  await holdOperatorCorner(game);
  await expect(game.locator('.operator-auth-title')).toHaveText('Set a 4-digit PIN');
  await tapPin(game, PIN);
  await game.locator('[data-testid="operator-set-pin"]').click();
  await expect(game.locator('.operator-body')).toBeVisible();
  await expect(game.locator('[data-testid="operator-event-name"]')).toHaveValue('Sky Shot');
  await expect(game.locator('[data-testid="operator-health-sessions"]')).toHaveText('0');
  await expect(game.locator('[data-testid="operator-health-fps"]')).not.toHaveText('n/a');
  await expect(game.locator('[data-testid="operator-scores"] .operator-score-row')).toHaveCount(2);

  await game.screenshot({ path: 'test-results/operator-panel.png' });

  await game.locator('[data-testid="operator-scores"] .operator-score-row').first().locator('button').click();
  await expect(game.locator('[data-testid="operator-scores"] .operator-score-row')).toHaveCount(1);
  await expect
    .poll(() => board.locator('[data-testid="today-column"] .row').count())
    .toBe(1);

  const downloadPromise = game.waitForEvent('download');
  await game.locator('[data-testid="operator-export-csv"]').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('sky-shot-scores.csv');
  const downloadPath = await download.path();
  const csv = await readFile(downloadPath, 'utf8');
  expect(csv).toContain('id,initials,score,rank,date,played_at');
  expect(csv).toContain('ABC,1200');
  expect(csv).not.toContain('ZZZ');

  await game.locator('[data-testid="operator-reset-today"]').click();
  await expect(game.locator('.operator-confirm')).toBeVisible();
  await game.locator('[data-testid="operator-reset-confirm"]').click();
  await expect(game.locator('[data-testid="operator-scores"]')).toContainText('No scores today');
  await expect
    .poll(() => board.locator('[data-testid="today-column"]').textContent())
    .toContain('No scores yet today');

  await game.locator('[data-testid="operator-event-name"]').fill('Cloud9 Night');
  await game.locator('[data-testid="operator-save-event"]').click();
  await expect(board.locator('#event-name')).toHaveText('Cloud9 Night', { timeout: 2000 });

  await game.locator('[data-testid="operator-toggle-sound"]').click();
  await expect(game.locator('[data-testid="operator-toggle-sound"]')).toHaveText('Sound: Off');
  await expect(game.locator('[data-testid="operator-toggle-sound"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await game.locator('[data-testid="operator-toggle-motion"]').click();
  await expect(game.locator('[data-testid="operator-toggle-motion"]')).toHaveText(
    'Reduced motion: On',
  );

  await game.keyboard.press('Escape');
  await expect(game.locator('[data-testid="operator-overlay"]')).toBeHidden();

  await game.reload();
  await expect(game.locator('#scene-label')).toHaveText('attract');
  await holdOperatorCorner(game);
  await expect(game.locator('.operator-auth-title')).toHaveText('Enter PIN');
  await tapPin(game, WRONG_PIN);
  await expect(game.locator('.operator-pin-message')).toHaveText('Wrong PIN. Try again.');
  await expect(game.locator('.operator-pin-box')).toHaveClass(/shake/);
  await tapPin(game, PIN);
  await expect(game.locator('.operator-body')).toBeVisible();
  await expect(game.locator('[data-testid="operator-toggle-sound"]')).toHaveText('Sound: Off');
  await expect(game.locator('[data-testid="operator-toggle-motion"]')).toHaveText(
    'Reduced motion: On',
  );
  await expect(game.locator('[data-testid="operator-event-name"]')).toHaveValue('Cloud9 Night');

  await game.locator('[data-testid="operator-close"]').click();
  await expect(game.locator('[data-testid="operator-overlay"]')).toBeHidden();

  expect(errors).toEqual([]);
});

test('opening the panel mid-run returns the game to attract', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`/?seed=${SEED}`);
  const box = await page.locator('#game').boundingBox();
  if (box === null) {
    throw new Error('Missing canvas bounding box');
  }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('#scene-label')).toHaveText('intro', { timeout: 5000 });
  await expect(page.locator('#scene-label')).toHaveText('drill', { timeout: 8000 });

  await holdOperatorCorner(page);
  await expect(page.locator('#scene-label')).toHaveText('attract');
  await expect(page.locator('.operator-auth-title')).toHaveText('Set a 4-digit PIN');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-testid="operator-overlay"]')).toBeHidden();
});
