#!/usr/bin/env node
/**
 * Booth soak harness for Sky Shot.
 *
 * Plays N simulated full runs against the production build (dist served by
 * vite preview on a dedicated port). A human-ish bot drives each run using
 * ONLY the window.__skyshot debug seams plus real Playwright mouse events.
 * Every run must finish at a cleanly zeroed attract screen with zero console
 * errors, sane frame stats, finite scores and an untouched leaderboard.
 *
 * The harness writes docs/soak-report.md with the real measured numbers.
 * Exit code 1 on any failed run or console error, 0 otherwise.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = 4179;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const REPORT_PATH = path.join(ROOT, 'docs', 'soak-report.md');
const VITE_BIN = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const DIST_INDEX = path.join(ROOT, 'dist', 'index.html');

const DEFAULT_RUNS = 500;
const DEFAULT_WORKERS = 2;
const FAST_TIME_SCALE = 4;

const FLICK_DELAY_MIN_MS = 120;
const FLICK_DELAY_MAX_MS = 400;
const FLICK_MISS_CHANCE = 0.1;
const REACTION_DELAY_MIN_MS = 180;
const REACTION_DELAY_MAX_MS = 350;
const REACTION_FALSE_START_CHANCE = 0.08;
const TRACK_DROP_EVERY_GAME_MS = 7000;
const TRACK_LERP = 0.85;
const TRACK_JITTER_RADIUS_FRACTION = 0.04;

const VIEWPORT_NOTE = '1280x720, devicePixelRatio 1';

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function withTimeout(promise, timeoutMs, label) {
  let timer = null;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`timeout after ${timeoutMs}ms: ${label}`)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== null) {
      clearTimeout(timer);
    }
  });
}

async function evalPage(page, fn) {
  return withTimeout(page.evaluate(fn), 6000, 'page.evaluate');
}

function check(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function safeJson(value) {
  try {
    const text = JSON.stringify(value);
    return text === undefined ? 'undefined' : text.slice(0, 200);
  } catch {
    return String(value);
  }
}

async function waitForValue(read, predicate, timeoutMs, intervalMs, label) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (predicate(value)) {
      return value;
    }
    if (Date.now() >= deadline) {
      throw new Error(`timeout waiting for ${label} (last value: ${safeJson(value)})`);
    }
    await sleep(intervalMs);
  }
}

async function clickAt(page, x, y) {
  await withTimeout(page.mouse.click(x, y), 4000, 'mouse.click');
}

async function moveAt(page, x, y) {
  await withTimeout(page.mouse.move(x, y), 4000, 'mouse.move');
}

async function pressDown(page) {
  await withTimeout(page.mouse.down(), 4000, 'mouse.down');
}

async function releaseUp(page) {
  await withTimeout(page.mouse.up(), 4000, 'mouse.up');
}

function mean(values) {
  if (values.length === 0) {
    return null;
  }
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return total / values.length;
}

function percentile(values, p) {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil(p * sorted.length));
  return sorted[rank - 1];
}

function median(values) {
  return percentile(values, 0.5);
}

function linearSlopePerHundred(points) {
  if (points.length < 2) {
    return null;
  }
  let sumX = 0;
  let sumY = 0;
  let sumXX = 0;
  let sumXY = 0;
  for (const point of points) {
    sumX += point.x;
    sumY += point.y;
    sumXX += point.x * point.x;
    sumXY += point.x * point.y;
  }
  const n = points.length;
  const denominator = n * sumXX - sumX * sumX;
  if (denominator === 0) {
    return null;
  }
  return ((n * sumXY - sumX * sumY) / denominator) * 100;
}

function failureClass(message) {
  const index = message.indexOf(':');
  return index === -1 ? message : message.slice(0, index);
}

function parsePositiveInt(raw, label) {
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    console.error(`${label} expects a positive integer, got: ${raw}`);
    process.exit(2);
  }
  return value;
}

function printUsage() {
  console.log('Usage: node tools/soak/soak.mjs [--runs N] [--workers W]');
  console.log('  --runs N     number of simulated full runs (default 500)');
  console.log('  --workers W  parallel pages (default 2)');
}

function parseArgs(argv) {
  const options = { runs: DEFAULT_RUNS, workers: DEFAULT_WORKERS };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--runs') {
      i += 1;
      options.runs = parsePositiveInt(argv[i], '--runs');
    } else if (arg.startsWith('--runs=')) {
      options.runs = parsePositiveInt(arg.slice('--runs='.length), '--runs');
    } else if (arg === '--workers') {
      i += 1;
      options.workers = parsePositiveInt(argv[i], '--workers');
    } else if (arg.startsWith('--workers=')) {
      options.workers = parsePositiveInt(arg.slice('--workers='.length), '--workers');
    } else if (arg === '--') {
      // pnpm forwards the separator as a positional argument.
      continue;
    } else if (arg === '--help' || arg === '-h') {
      printUsage();
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      printUsage();
      process.exit(2);
    }
  }
  options.workers = Math.min(options.workers, options.runs);
  return options;
}

function stderrTail(stderr) {
  const text = stderr.trim();
  return text === '' ? '' : `stderr: ${text.slice(-500)}`;
}

async function startPreview() {
  if (!existsSync(DIST_INDEX)) {
    throw new Error('dist/index.html is missing. Run pnpm build first.');
  }
  if (!existsSync(VITE_BIN)) {
    throw new Error('node_modules/vite/bin/vite.js is missing. Run pnpm install first.');
  }
  const server = spawn(
    process.execPath,
    [VITE_BIN, 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
    { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'] },
  );
  let stderr = '';
  server.stderr.on('data', (chunk) => {
    stderr += String(chunk);
  });
  const deadline = Date.now() + 30000;
  for (;;) {
    if (server.exitCode !== null) {
      throw new Error(`vite preview exited early (code ${server.exitCode}). ${stderrTail(stderr)}`);
    }
    try {
      const response = await fetch(`${BASE_URL}/`, { signal: AbortSignal.timeout(1500) });
      if (response.ok) {
        return server;
      }
    } catch {
      // Not ready yet, keep polling.
    }
    if (Date.now() > deadline) {
      server.kill('SIGKILL');
      throw new Error(`vite preview did not become ready on port ${PORT}. ${stderrTail(stderr)}`);
    }
    await sleep(200);
  }
}

async function stopPreview(server) {
  if (server.exitCode !== null) {
    return;
  }
  server.kill('SIGTERM');
  const deadline = Date.now() + 5000;
  while (server.exitCode === null && Date.now() < deadline) {
    await sleep(100);
  }
  if (server.exitCode === null) {
    server.kill('SIGKILL');
  }
}

// In-page probes. Each function is serialized into the page, so it must be
// self-contained and reference only browser globals.

function readBootExpression() {
  const debug = window.__skyshot;
  if (!debug) {
    return null;
  }
  return { scene: debug.scene(), timeScale: debug.timeScale(), version: debug.version };
}

function readHeapExpression() {
  return performance.memory ? performance.memory.usedJSHeapSize : null;
}

async function probeBoardExpression() {
  const out = { available: false, reason: '', scoresSig: '', localSig: '', metaSig: '', sessions: null };
  try {
    const localEntries = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key !== null) {
        localEntries.push(`${key}=${String(localStorage.getItem(key))}`);
      }
    }
    localEntries.sort();
    out.localSig = localEntries.join('|');
    const db = await new Promise((resolve) => {
      const request = indexedDB.open('skyshot');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    });
    if (db === null) {
      out.reason = 'indexedDB open failed';
      return out;
    }
    if (!db.objectStoreNames.contains('scores') || !db.objectStoreNames.contains('meta')) {
      out.reason = 'board stores missing';
      db.close();
      return out;
    }
    const data = await new Promise((resolve) => {
      const transaction = db.transaction(['scores', 'meta'], 'readonly');
      const scoresRequest = transaction.objectStore('scores').getAll();
      const metaRequest = transaction.objectStore('meta').getAll();
      transaction.oncomplete = () => resolve({ scores: scoresRequest.result, meta: metaRequest.result });
      transaction.onerror = () => resolve(null);
      transaction.onabort = () => resolve(null);
    });
    db.close();
    if (data === null) {
      out.reason = 'board read transaction failed';
      return out;
    }
    const scoreRows = [];
    const rawScores = Array.isArray(data.scores) ? data.scores : [];
    rawScores.sort((a, b) => a.id - b.id);
    for (const row of rawScores) {
      scoreRows.push(JSON.stringify(row));
    }
    out.scoresSig = scoreRows.join('|');
    const metaEntries = [];
    const rawMeta = Array.isArray(data.meta) ? data.meta : [];
    for (const row of rawMeta) {
      if (row.key === 'sessionsPlayed') {
        out.sessions = row.value;
        continue;
      }
      metaEntries.push(`${row.key}=${JSON.stringify(row.value)}`);
    }
    metaEntries.sort();
    out.metaSig = metaEntries.join('|');
    out.available = true;
    return out;
  } catch (error) {
    out.reason = String(error);
    return out;
  }
}

function readFlickExpression() {
  const debug = window.__skyshot;
  if (!debug) {
    return null;
  }
  const target = debug.flickTarget();
  const stats = debug.flickStats();
  const latency = debug.inputLatency();
  return {
    scene: debug.scene(),
    phase: debug.drillPhase(),
    target: target === null ? null : { nx: target.nx, ny: target.ny, r: target.r },
    stats: stats === null ? null : { hits: stats.hits, misses: stats.misses, timeLeftMs: stats.timeLeftMs },
    latency: latency === null ? null : { avgMs: latency.avgMs, p95Ms: latency.p95Ms },
  };
}

function readReactionExpression() {
  const debug = window.__skyshot;
  if (!debug) {
    return null;
  }
  const phase = debug.reactionPhase();
  const target = debug.reactionTarget();
  const stats = debug.reactionStats();
  return {
    scene: debug.scene(),
    phase,
    target: target === null ? null : { nx: target.nx, ny: target.ny },
    stats: stats === null ? null : { hits: stats.hits, misses: stats.misses, falseStarts: stats.falseStarts },
  };
}

function readTrackExpression() {
  const debug = window.__skyshot;
  if (!debug) {
    return null;
  }
  const target = debug.trackTarget();
  const stats = debug.trackStats();
  return {
    scene: debug.scene(),
    target: target === null ? null : { nx: target.nx, ny: target.ny, r: target.r },
    stats: stats === null ? null : { onTargetMs: stats.onTargetMs, elapsedMs: stats.elapsedMs, onTarget: stats.onTarget },
  };
}

function readResultsExpression() {
  const debug = window.__skyshot;
  if (!debug) {
    return null;
  }
  const summary = debug.resultsSummary();
  const view = debug.resultsView();
  const frame = debug.frameStats();
  const latency = debug.inputLatency();
  return {
    scene: debug.scene(),
    seed: debug.seed(),
    summary:
      summary === null
        ? null
        : {
            totalScore: summary.totalScore,
            seed: summary.seed,
            accuracyPct: summary.accuracyPct,
            reactionHits: summary.drillStats.reactionHits,
            reactionMisses: summary.drillStats.reactionMisses,
            trackOnTargetMs: summary.drillStats.trackOnTargetMs,
            trackCoveragePct: summary.drillStats.trackCoveragePct,
            flickHits: summary.drillStats.flickHits,
            flickBestStreak: summary.drillStats.flickBestStreak,
          },
    view:
      view === null
        ? null
        : {
            revealed: view.revealed,
            testRun: view.testRun,
            testRunNote: view.testRunNote,
            persistNote: view.persistNote,
            nextPlayer: view.nextPlayer,
          },
    frame: { count: frame.count, avgMs: frame.avgMs, p95Ms: frame.p95Ms, maxMs: frame.maxMs, fps: frame.fps },
    latency: latency === null ? null : { avgMs: latency.avgMs, p95Ms: latency.p95Ms },
    heapUsed: performance.memory ? performance.memory.usedJSHeapSize : null,
  };
}

function readResetExpression() {
  const debug = window.__skyshot;
  if (!debug) {
    return null;
  }
  return {
    scene: debug.scene(),
    seed: debug.seed(),
    drillPhase: debug.drillPhase(),
    flickStats: debug.flickStats(),
    reactionStats: debug.reactionStats(),
    trackStats: debug.trackStats(),
    resultsSummary: debug.resultsSummary(),
    resultsView: debug.resultsView(),
    initialsState: debug.initialsState(),
    flickTarget: debug.flickTarget(),
    reactionTarget: debug.reactionTarget(),
    trackTarget: debug.trackTarget(),
  };
}

// Bot: one drill at a time, driven only through the debug seams.

async function playFlick(page, box, rng, bot) {
  const startDeadline = Date.now() + 12000;
  for (;;) {
    const snap = await evalPage(page, readFlickExpression);
    if (snap !== null && snap.scene === 'drill' && snap.stats !== null) {
      break;
    }
    if (snap !== null && snap.scene !== 'drill' && snap.scene !== 'intro') {
      throw new Error(`flick start: unexpected scene ${snap.scene}`);
    }
    if (Date.now() > startDeadline) {
      throw new Error('flick start: drill did not start');
    }
    await sleep(25);
  }

  const loopDeadline = Date.now() + 20000;
  for (;;) {
    if (Date.now() > loopDeadline) {
      throw new Error('flick: drill did not finish in time');
    }
    const snap = await evalPage(page, readFlickExpression);
    if (snap === null || snap.scene !== 'drill' || snap.stats === null) {
      break;
    }
    if (snap.latency !== null) {
      bot.latency = snap.latency;
    }
    if (snap.phase === 'playing' && snap.target !== null) {
      const delayMs = FLICK_DELAY_MIN_MS + rng() * (FLICK_DELAY_MAX_MS - FLICK_DELAY_MIN_MS);
      if (snap.stats.timeLeftMs > (delayMs + 60) * FAST_TIME_SCALE) {
        await sleep(delayMs);
        const current = await evalPage(page, readFlickExpression);
        if (
          current !== null &&
          current.scene === 'drill' &&
          current.stats !== null &&
          current.phase === 'playing' &&
          current.target !== null
        ) {
          const radiusPx = current.target.r * Math.min(box.width, box.height);
          let clickX = box.x + current.target.nx * box.width;
          let clickY = box.y + current.target.ny * box.height;
          if (rng() < FLICK_MISS_CHANCE) {
            const angle = rng() * Math.PI * 2;
            const offset = radiusPx * 2.6;
            let missX = clickX + Math.cos(angle) * offset;
            let missY = clickY + Math.sin(angle) * offset;
            if (
              missX < box.x + 8 ||
              missX > box.x + box.width - 8 ||
              missY < box.y + 8 ||
              missY > box.y + box.height - 8
            ) {
              missX = clickX - Math.cos(angle) * offset;
              missY = clickY - Math.sin(angle) * offset;
            }
            clickX = clamp(missX, box.x + 4, box.x + box.width - 4);
            clickY = clamp(missY, box.y + 4, box.y + box.height - 4);
            bot.flickDeliberateMisses += 1;
          } else {
            clickX += (rng() * 2 - 1) * radiusPx * 0.3;
            clickY += (rng() * 2 - 1) * radiusPx * 0.3;
          }
          await clickAt(page, clickX, clickY);
          bot.flickClicks += 1;
          await sleep(15);
          continue;
        }
      } else {
        await sleep(25);
        continue;
      }
    }
    await sleep(25);
  }
}

async function playReaction(page, box, rng, bot) {
  const startDeadline = Date.now() + 12000;
  for (;;) {
    const snap = await evalPage(page, readReactionExpression);
    if (snap !== null && snap.scene === 'drill' && snap.stats !== null) {
      break;
    }
    if (snap !== null && snap.scene !== 'drill' && snap.scene !== 'intro' && snap.scene !== 'results') {
      throw new Error(`reaction start: unexpected scene ${snap.scene}`);
    }
    if (Date.now() > startDeadline) {
      throw new Error('reaction start: drill did not start');
    }
    await sleep(25);
  }

  let rolledForWait = false;
  const loopDeadline = Date.now() + 20000;
  for (;;) {
    if (Date.now() > loopDeadline) {
      throw new Error('reaction: drill did not finish in time');
    }
    const snap = await evalPage(page, readReactionExpression);
    if (snap === null || snap.scene !== 'drill' || snap.stats === null) {
      break;
    }
    if (snap.phase !== 'wait') {
      rolledForWait = false;
    }
    if (snap.phase === 'wait') {
      if (!rolledForWait) {
        rolledForWait = true;
        if (rng() < REACTION_FALSE_START_CHANCE) {
          await sleep(30 + rng() * 70);
          const current = await evalPage(page, readReactionExpression);
          if (current !== null && current.scene === 'drill' && current.phase === 'wait') {
            await clickAt(page, box.x + box.width / 2, box.y + box.height / 2);
            bot.reactionFalseStarts += 1;
            rolledForWait = false;
          }
        }
      }
      await sleep(10);
      continue;
    }
    if (snap.phase === 'flash' && snap.target !== null) {
      const delayMs = REACTION_DELAY_MIN_MS + rng() * (REACTION_DELAY_MAX_MS - REACTION_DELAY_MIN_MS);
      await sleep(delayMs);
      const current = await evalPage(page, readReactionExpression);
      if (current !== null && current.scene === 'drill' && current.phase === 'flash' && current.target !== null) {
        const clickX = box.x + current.target.nx * box.width;
        const clickY = box.y + current.target.ny * box.height;
        await clickAt(page, clickX, clickY);
        bot.reactionClicks += 1;
      }
      await sleep(10);
      continue;
    }
    await sleep(10);
  }
}

async function playTrack(page, box, rng, bot) {
  const startDeadline = Date.now() + 12000;
  let first = null;
  for (;;) {
    first = await evalPage(page, readTrackExpression);
    if (first !== null && first.scene === 'drill' && first.stats !== null && first.target !== null) {
      break;
    }
    if (first !== null && first.scene === 'results') {
      throw new Error('track start: run ended before the track drill began');
    }
    if (Date.now() > startDeadline) {
      throw new Error('track start: drill did not start');
    }
    await sleep(20);
  }

  let pointerX = box.x + first.target.nx * box.width;
  let pointerY = box.y + first.target.ny * box.height;
  await moveAt(page, pointerX, pointerY);
  await pressDown(page);
  let pressed = true;
  let nextDropGameMs = TRACK_DROP_EVERY_GAME_MS;

  const loopDeadline = Date.now() + 20000;
  for (;;) {
    if (Date.now() > loopDeadline) {
      throw new Error('track: drill did not finish in time');
    }
    const snap = await evalPage(page, readTrackExpression);
    if (snap === null || snap.scene !== 'drill' || snap.stats === null) {
      break;
    }
    if (snap.target === null) {
      await sleep(10);
      continue;
    }
    if (pressed && snap.stats.elapsedMs >= nextDropGameMs) {
      await releaseUp(page);
      pressed = false;
      bot.trackDrops += 1;
      nextDropGameMs += TRACK_DROP_EVERY_GAME_MS;
      const dropWallMs = (220 + rng() * 160) / FAST_TIME_SCALE;
      await sleep(dropWallMs);
      continue;
    }
    const radiusPx = snap.target.r * Math.min(box.width, box.height);
    const targetX = box.x + snap.target.nx * box.width;
    const targetY = box.y + snap.target.ny * box.height;
    pointerX = clamp(
      pointerX + (targetX - pointerX) * TRACK_LERP + (rng() * 2 - 1) * radiusPx * TRACK_JITTER_RADIUS_FRACTION,
      box.x + 4,
      box.x + box.width - 4,
    );
    pointerY = clamp(
      pointerY + (targetY - pointerY) * TRACK_LERP + (rng() * 2 - 1) * radiusPx * TRACK_JITTER_RADIUS_FRACTION,
      box.y + 4,
      box.y + box.height - 4,
    );
    await moveAt(page, pointerX, pointerY);
    if (!pressed) {
      await pressDown(page);
      pressed = true;
    }
    await sleep(6);
  }
  if (pressed) {
    await releaseUp(page);
  }
}

async function runOnce(context, runIndex) {
  const runStartedAt = Date.now();
  const rng = mulberry32(((runIndex + 1) * 0x9e3779b9) >>> 0);
  const result = {
    run: runIndex,
    ok: false,
    failure: null,
    wallMs: 0,
    frame: null,
    latency: null,
    heapBefore: null,
    heapAfter: null,
    score: null,
    reactionHits: 0,
    trackOnTargetMs: 0,
    flickClicks: 0,
    flickDeliberateMisses: 0,
    reactionClicks: 0,
    reactionFalseStarts: 0,
    trackDrops: 0,
    boardProbeAvailable: false,
    boardUntouched: null,
    sessionsDelta: null,
    usedAutoReset: false,
    consoleErrorCount: 0,
    finishedAt: 0,
  };
  const consoleErrors = [];
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(`console: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => {
    consoleErrors.push(`pageerror: ${error.message}`);
  });

  try {
    await withTimeout(
      page.goto(`${BASE_URL}/?fast=1&seed=${runIndex}`, { waitUntil: 'load', timeout: 20000 }),
      25000,
      'page.goto',
    );

    const boot = await waitForValue(
      () => evalPage(page, readBootExpression),
      (value) => value !== null && value.scene === 'attract',
      15000,
      25,
      'debug tools and attract scene',
    );
    check(boot.timeScale === FAST_TIME_SCALE, `fast mode: expected timeScale ${FAST_TIME_SCALE}, got ${boot.timeScale}`);

    await sleep(250);
    result.heapBefore = await evalPage(page, readHeapExpression);
    const boardBefore = await evalPage(page, probeBoardExpression);

    const box = await waitForValue(
      () => withTimeout(page.locator('#game').boundingBox(), 4000, 'canvas boundingBox'),
      (value) => value !== null && value.width > 0 && value.height > 0,
      5000,
      50,
      'visible canvas',
    );

    await clickAt(page, box.x + box.width / 2, box.y + box.height / 2);

    const bot = { flickClicks: 0, flickDeliberateMisses: 0, reactionClicks: 0, reactionFalseStarts: 0, trackDrops: 0, latency: null };
    await playFlick(page, box, rng, bot);
    await playReaction(page, box, rng, bot);
    await playTrack(page, box, rng, bot);

    result.flickClicks = bot.flickClicks;
    result.flickDeliberateMisses = bot.flickDeliberateMisses;
    result.reactionClicks = bot.reactionClicks;
    result.reactionFalseStarts = bot.reactionFalseStarts;
    result.trackDrops = bot.trackDrops;
    result.latency = bot.latency;
    check(bot.flickClicks > 0, 'bot: no flick clicks were made');

    const snapshot = await waitForValue(
      () => evalPage(page, readResultsExpression),
      (value) =>
        value !== null &&
        value.scene === 'results' &&
        value.summary !== null &&
        value.view !== null &&
        value.view.revealed === true,
      12000,
      30,
      'results scene',
    );

    check(snapshot.seed === runIndex, `seed echo: expected ${runIndex}, got ${snapshot.seed}`);
    check(snapshot.summary.seed === runIndex, `results seed: expected ${runIndex}, got ${snapshot.summary.seed}`);
    check(
      Number.isFinite(snapshot.summary.totalScore) && snapshot.summary.totalScore >= 0,
      `score finiteness: ${snapshot.summary.totalScore}`,
    );
    check(
      Number.isFinite(snapshot.summary.reactionHits) && snapshot.summary.reactionHits > 0,
      `reaction hits: ${snapshot.summary.reactionHits}`,
    );
    check(
      Number.isFinite(snapshot.summary.trackOnTargetMs) && snapshot.summary.trackOnTargetMs > 0,
      `track onTargetMs: ${snapshot.summary.trackOnTargetMs}`,
    );

    const frame = snapshot.frame;
    check(
      frame.count > 0 &&
        Number.isFinite(frame.avgMs) &&
        Number.isFinite(frame.p95Ms) &&
        Number.isFinite(frame.maxMs) &&
        Number.isFinite(frame.fps),
      `frame stats invalid: ${safeJson(frame)}`,
    );
    check(frame.fps >= 50, `fps>=50: ${frame.fps}`);

    check(
      snapshot.view !== null && snapshot.view.testRun === true,
      `board unpolluted: testRun flag is ${snapshot.view === null ? 'null' : snapshot.view.testRun}`,
    );
    result.frame = frame;
    result.heapAfter = snapshot.heapUsed;
    result.score = snapshot.summary.totalScore;
    result.reactionHits = snapshot.summary.reactionHits;
    result.trackOnTargetMs = snapshot.summary.trackOnTargetMs;

    // Return to attract via the NEXT PLAYER button, else wait for auto reset.
    const nextRect = snapshot.view.nextPlayer;
    if (nextRect.nw > 0 && nextRect.nh > 0) {
      const nextX = box.x + (nextRect.nx + nextRect.nw / 2) * box.width;
      const nextY = box.y + (nextRect.ny + nextRect.nh / 2) * box.height;
      await clickAt(page, nextX, nextY);
    } else {
      result.usedAutoReset = true;
    }
    let reset = null;
    if (!result.usedAutoReset) {
      try {
        reset = await waitForValue(
          () => evalPage(page, readResetExpression),
          (value) => value !== null && value.scene === 'attract',
          8000,
          30,
          'attract after NEXT PLAYER click',
        );
      } catch {
        result.usedAutoReset = true;
      }
    }
    if (reset === null) {
      reset = await waitForValue(
        () => evalPage(page, readResetExpression),
        (value) => value !== null && value.scene === 'attract',
        16000,
        100,
        'attract after results auto reset',
      );
    }

    check(reset.scene === 'attract', `clean reset: scene is ${reset.scene}`);
    check(reset.seed === null, `clean reset: seed leaked (${reset.seed})`);
    check(reset.drillPhase === null, 'clean reset: drillPhase leaked');
    check(reset.flickStats === null, 'clean reset: flick stats leaked');
    check(reset.reactionStats === null, 'clean reset: reaction stats leaked');
    check(reset.trackStats === null, 'clean reset: track stats leaked');
    check(reset.resultsSummary === null, 'clean reset: results summary leaked');
    check(reset.resultsView === null, 'clean reset: results view leaked');
    check(reset.initialsState === null, 'clean reset: initials state leaked');
    check(reset.flickTarget === null, 'clean reset: flick target leaked');
    check(reset.reactionTarget === null, 'clean reset: reaction target leaked');
    check(reset.trackTarget === null, 'clean reset: track target leaked');

    await sleep(300);
    const boardAfter = await evalPage(page, probeBoardExpression);
    result.boardProbeAvailable = boardBefore.available && boardAfter.available;
    if (result.boardProbeAvailable) {
      check(
        boardAfter.scoresSig === boardBefore.scoresSig,
        'board unpolluted: score rows changed during a fast run',
      );
      check(
        boardAfter.localSig === boardBefore.localSig,
        'board unpolluted: localStorage changed during a fast run',
      );
      check(boardAfter.metaSig === boardBefore.metaSig, 'board unpolluted: board meta changed during a fast run');
      result.boardUntouched = true;
      const beforeSessions = Number(boardBefore.sessions);
      const afterSessions = Number(boardAfter.sessions);
      if (Number.isFinite(beforeSessions) && Number.isFinite(afterSessions)) {
        result.sessionsDelta = afterSessions - beforeSessions;
      }
    }

    check(
      consoleErrors.length === 0,
      `console errors: ${consoleErrors.length} (${consoleErrors.slice(0, 3).join(' | ')})`,
    );
    result.ok = true;
  } catch (error) {
    result.failure = error instanceof Error ? error.message : String(error);
  } finally {
    result.consoleErrorCount = consoleErrors.length;
    result.wallMs = Date.now() - runStartedAt;
    result.finishedAt = Date.now();
    await page.close().catch(() => undefined);
  }
  return result;
}

function printProgress(done, total, result) {
  const heap = result.heapAfter !== null ? result.heapAfter : result.heapBefore;
  const heapText = heap === null ? 'n/a' : `${(heap / 1048576).toFixed(1)}MB`;
  const fpsText = result.frame === null ? 'n/a' : result.frame.fps.toFixed(1);
  const p95Text = result.frame === null ? 'n/a' : `${result.frame.p95Ms.toFixed(1)}ms`;
  const status = result.ok ? 'ok' : `FAIL(${result.failure})`;
  console.log(`run ${done}/${total} fps=${fpsText} p95=${p95Text} heap=${heapText} ${status}`);
}

async function runWorker(context, runIndices, options, results, completed) {
  for (const runIndex of runIndices) {
    const result = await runOnce(context, runIndex);
    results.push(result);
    completed.count += 1;
    printProgress(completed.count, options.runs, result);
  }
}

function summarize(results, options, wallMs, chromiumVersion) {
  const completed = results.filter((item) => item.ok);
  const failed = results.filter((item) => !item.ok);
  const failureCounts = new Map();
  for (const item of failed) {
    const key = failureClass(item.failure === null ? 'unknown' : item.failure);
    failureCounts.set(key, (failureCounts.get(key) ?? 0) + 1);
  }

  const frameAvgValues = completed.map((item) => item.frame.avgMs);
  const frameP95Values = completed.map((item) => item.frame.p95Ms);
  const frameMaxValues = completed.map((item) => item.frame.maxMs);
  const fpsValues = completed.map((item) => item.frame.fps);

  const latencyRuns = completed.filter((item) => item.latency !== null);
  const latencyAvgValues = latencyRuns.map((item) => item.latency.avgMs);
  const latencyP95Values = latencyRuns.map((item) => item.latency.p95Ms);

  const heapRuns = completed
    .filter((item) => item.heapAfter !== null)
    .sort((a, b) => a.finishedAt - b.finishedAt);
  const quartile = Math.max(1, Math.floor(heapRuns.length / 4));
  const heapFirst = heapRuns.slice(0, quartile);
  const heapLast = heapRuns.slice(Math.max(0, heapRuns.length - quartile));
  const heapSlopePoints = heapRuns.map((item) => ({ x: item.run, y: item.heapAfter / 1048576 }));

  const untouchedCount = completed.filter((item) => item.boardUntouched === true).length;
  const probeSkipped = completed.filter((item) => item.boardProbeAvailable === false).length;
  const autoResetCount = completed.filter((item) => item.usedAutoReset).length;
  const sessionsIncrements = completed.reduce((total, item) => total + (item.sessionsDelta ?? 0), 0);

  const cpu = os.cpus()[0];
  const machine = {
    vcpus: os.cpus().length,
    model: cpu === undefined ? 'unknown' : cpu.model,
    memoryGiB: os.totalmem() / 1073741824,
    platform: `${os.platform()} ${os.release()} ${os.arch()}`,
    node: process.version,
    chromium: chromiumVersion,
  };

  return {
    options,
    wallMs,
    machine,
    completed,
    failed,
    failureCounts,
    frame: {
      p50: median(frameAvgValues),
      p95: percentile(frameP95Values, 0.95),
      max: frameMaxValues.length === 0 ? null : Math.max(...frameMaxValues),
      fpsMin: fpsValues.length === 0 ? null : Math.min(...fpsValues),
      fpsMedian: median(fpsValues),
      fpsAvg: mean(fpsValues),
    },
    latency: {
      runs: latencyRuns.length,
      avg: mean(latencyAvgValues),
      p95: percentile(latencyP95Values, 0.95),
    },
    heap: {
      runs: heapRuns.length,
      firstAttractMean: mean(heapFirst.map((item) => item.heapBefore)),
      firstResultsMean: mean(heapFirst.map((item) => item.heapAfter)),
      lastResultsMean: mean(heapLast.map((item) => item.heapAfter)),
      maxBytes: heapRuns.length === 0 ? null : Math.max(...heapRuns.map((item) => item.heapAfter)),
      slopeMbPerHundredRuns: linearSlopePerHundred(heapSlopePoints),
    },
    board: {
      untouchedCount,
      probeSkipped,
      sessionsIncrements,
      expectedSessions: completed.length,
    },
    autoResetCount,
    wallPerRunMean: mean(results.map((item) => item.wallMs)),
    totalConsoleErrors: results.reduce((total, item) => total + item.consoleErrorCount, 0),
    consoleErrorRuns: results.filter((item) => item.consoleErrorCount > 0).length,
    bot: {
      flickClicksMean: mean(completed.map((item) => item.flickClicks)),
      flickMissesMean: mean(completed.map((item) => item.flickDeliberateMisses)),
      reactionClicksMean: mean(completed.map((item) => item.reactionClicks)),
      falseStartsMean: mean(completed.map((item) => item.reactionFalseStarts)),
      trackDropsMean: mean(completed.map((item) => item.trackDrops)),
      scoreMin: completed.length === 0 ? null : Math.min(...completed.map((item) => item.score)),
      scoreMax: completed.length === 0 ? null : Math.max(...completed.map((item) => item.score)),
      scoreMean: mean(completed.map((item) => item.score)),
    },
  };
}

function fmt(value, digits = 2) {
  return value === null || value === undefined ? 'n/a' : value.toFixed(digits);
}

function fmtMb(bytes) {
  return bytes === null || bytes === undefined ? 'n/a' : `${(bytes / 1048576).toFixed(1)} MB`;
}

function fmtSeconds(ms) {
  return ms === null || ms === undefined ? 'n/a' : `${(ms / 1000).toFixed(1)} s`;
}

function passLine(passed, detail) {
  return `${passed ? 'PASS' : 'FAIL'}: ${detail}`;
}

function buildReport(summary) {
  const { options, machine } = summary;
  const runs = options.runs;
  const workers = options.workers;
  const completedCount = summary.completed.length;
  const failedCount = summary.failed.length;
  const lines = [];

  lines.push('# Booth soak report');
  lines.push('');
  lines.push(`Generated: ${new Date().toISOString()} (UTC) by tools/soak/soak.mjs. Real measured numbers only.`);
  lines.push('');
  lines.push(`Command: node tools/soak/soak.mjs --runs ${runs} --workers ${workers}`);
  lines.push(`Full run command: pnpm test:soak -- --runs 500 --workers 2`);
  lines.push('');
  lines.push('## Setup');
  lines.push('');
  lines.push(`- Runs: ${runs} (completed ${completedCount}, failed ${failedCount})`);
  lines.push(`- Workers: ${workers} parallel pages, one fresh page per run, one browser context per worker`);
  lines.push(
    `- Machine: ${machine.vcpus} vCPU (${machine.model}), ${machine.memoryGiB.toFixed(1)} GiB RAM, ${machine.platform}`,
  );
  lines.push(`- Node ${machine.node}, headless Chromium ${machine.chromium}`);
  lines.push(`- Build: production dist served by vite preview on ${BASE_URL} (port ${PORT}, no other server)`);
  lines.push(`- Page: ${BASE_URL}/?fast=1&seed=<runIndex>, viewport ${VIEWPORT_NOTE}`);
  lines.push(
    '- Mode: fast=1 with an explicit seed runs the simulation at 4x, so one 60 s booth run takes about 15 s wall clock',
  );
  lines.push('');
  lines.push('## Aggregate numbers');
  lines.push('');
  lines.push('| Metric | Value |');
  lines.push('| --- | --- |');
  lines.push(`| Frame work p50 (median of per-run averages) | ${fmt(summary.frame.p50)} ms |`);
  lines.push(`| Frame work p95 (p95 of per-run p95s) | ${fmt(summary.frame.p95)} ms |`);
  lines.push(`| Frame work max (worst single frame) | ${fmt(summary.frame.max)} ms |`);
  lines.push(`| FPS min | ${fmt(summary.frame.fpsMin, 1)} |`);
  lines.push(`| FPS median | ${fmt(summary.frame.fpsMedian, 1)} |`);
  lines.push(`| FPS mean | ${fmt(summary.frame.fpsAvg, 1)} |`);
  lines.push(`| Input latency avg (mean of per-run averages) | ${fmt(summary.latency.avg)} ms |`);
  lines.push(`| Input latency p95 (p95 of per-run p95s) | ${fmt(summary.latency.p95)} ms |`);
  lines.push(`| JS heap at attract, first quartile mean | ${fmtMb(summary.heap.firstAttractMean)} |`);
  lines.push(`| JS heap at results, first quartile mean | ${fmtMb(summary.heap.firstResultsMean)} |`);
  lines.push(`| JS heap at results, last quartile mean | ${fmtMb(summary.heap.lastResultsMean)} |`);
  lines.push(`| JS heap max | ${fmtMb(summary.heap.maxBytes)} |`);
  lines.push(`| Heap trend (linear fit) | ${fmt(summary.heap.slopeMbPerHundredRuns)} MB per 100 runs |`);
  lines.push(`| Wall time total | ${fmtSeconds(summary.wallMs)} |`);
  lines.push(`| Wall time per run, mean | ${fmtSeconds(summary.wallPerRunMean)} |`);
  lines.push(`| Console errors + pageerrors | ${summary.totalConsoleErrors} |`);
  lines.push(`| Failed runs | ${failedCount} |`);
  lines.push(
    `| Board untouched (no fast run persisted) | ${summary.board.untouchedCount}/${completedCount} probed, ${summary.board.probeSkipped} skipped`,
  );
  lines.push('');
  lines.push('## Assertions');
  lines.push('');
  lines.push('| Check | Result |');
  lines.push('| --- | --- |');
  lines.push(
    `| No console errors or pageerrors | ${passLine(summary.totalConsoleErrors === 0, `${summary.totalConsoleErrors} across ${runs} runs (${summary.consoleErrorRuns} runs affected)`)} |`,
  );
  lines.push(
    `| Every run reached results | ${passLine(completedCount === runs, `${completedCount}/${runs}`)} |`,
  );
  lines.push(
    `| FPS >= 50 in every run | ${passLine((summary.failureCounts.get('fps>=50') ?? 0) === 0, `min ${fmt(summary.frame.fpsMin, 1)}`)} |`,
  );
  lines.push(
    `| Scores finite, >= 0, seed echoed | ${passLine((summary.failureCounts.get('score finiteness') ?? 0) === 0 && (summary.failureCounts.get('seed echo') ?? 0) === 0, `${completedCount}/${runs} runs`)} |`,
  );
  lines.push(
    `| reactionHits > 0 and track onTargetMs > 0 | ${passLine((summary.failureCounts.get('reaction hits') ?? 0) === 0 && (summary.failureCounts.get('track onTargetMs') ?? 0) === 0, `${completedCount}/${runs} runs`)} |`,
  );
  const resetFailures = [...summary.failureCounts.keys()].filter((key) => key.startsWith('clean reset')).reduce(
    (total, key) => total + (summary.failureCounts.get(key) ?? 0),
    0,
  );
  lines.push(
    `| NEXT PLAYER returns to a zeroed attract state | ${passLine(resetFailures === 0, `${completedCount}/${runs} runs (${summary.autoResetCount} via idle auto reset)`)} |`,
  );
  const boardFailures = [...summary.failureCounts.keys()].filter((key) => key === 'board unpolluted').reduce(
    (total, key) => total + (summary.failureCounts.get(key) ?? 0),
    0,
  );
  lines.push(
    `| Fast runs never reach the board | ${passLine(boardFailures === 0, `${summary.board.untouchedCount}/${completedCount} runs verified via direct IndexedDB probes, ${summary.board.probeSkipped} skipped`)} |`,
  );
  lines.push('');
  lines.push('## Bot behavior (means per completed run)');
  lines.push('');
  lines.push(`- Flick clicks: ${fmt(summary.bot.flickClicksMean, 1)} (deliberate misses ${fmt(summary.bot.flickMissesMean, 1)})`);
  lines.push(
    `- Reaction clicks: ${fmt(summary.bot.reactionClicksMean, 1)} (false starts ${fmt(summary.bot.falseStartsMean, 1)})`,
  );
  lines.push(`- Track hold drops: ${fmt(summary.bot.trackDropsMean, 1)}`);
  lines.push(
    `- Score: mean ${fmt(summary.bot.scoreMean, 0)}, min ${fmt(summary.bot.scoreMin, 0)}, max ${fmt(summary.bot.scoreMax, 0)}`,
  );
  lines.push(
    `- sessionsPlayed increments observed: ${summary.board.sessionsIncrements} (expected ${summary.board.expectedSessions} from completed runs)`,
  );
  lines.push('');
  lines.push('## Failures');
  lines.push('');
  if (summary.failed.length === 0) {
    lines.push('None.');
  } else {
    for (const item of summary.failed) {
      lines.push(`- Run ${item.run}: ${item.failure} (console errors: ${item.consoleErrorCount})`);
    }
  }
  lines.push('');
  lines.push('## Methodology');
  lines.push('');
  lines.push(
    'The harness serves the production build with vite preview on a dedicated port and never starts a dev server. ' +
      'Each run opens a fresh page at ?fast=1&seed=<runIndex>. Because the URL carries an explicit seed, the app honors ' +
      'fast mode and runs the simulation at 4x, so the full 60 s booth run (three 20 s drills plus intro cards) takes ' +
      'roughly 15 s of wall clock while the frame loop still renders every real frame.',
  );
  lines.push(
    'The bot plays using only the window.__skyshot debug seams plus real Playwright mouse events: a center click starts ' +
      'the run from attract, flick clicks aim at flickTarget with 120 to 400 ms randomized human-ish delays and a 10% ' +
      'deliberate miss chance, reaction clicks fire 180 to 350 ms after the flash phase appears at reactionTarget with an ' +
      '8% false start chance, and the track pointer follows trackTarget with a lerp plus jitter while dropping the hold ' +
      'about every 7 s of drill time. Intro cards auto-advance. The bot leaves results through the NEXT PLAYER button ' +
      'and verifies that attract comes back fully zeroed (seed, drill phases, drill stats, targets, results and initials ' +
      'views all null).',
  );
  lines.push(
    'Per run the harness records the app frameStats window (600-frame rolling buffer: count, average, p95, max, fps), ' +
      'inputLatency from the app tracker, JS heap via performance.memory.usedJSHeapSize at attract before the run and at ' +
      'results after it, every console error and pageerror, and a direct read of the IndexedDB board stores plus ' +
      'localStorage before and after each run. Fast runs must never write to the board: the app flags them as test runs ' +
      'and the score sink refuses them, which the probes verify on disk. Aggregates: frame p50 is the median of per-run ' +
      'average frame work, p95 is the 95th percentile of per-run p95 values (nearest rank), max is the worst single frame ' +
      'observed in any run; heap trend is a least-squares slope over per-run results-heap samples; input latency avg is ' +
      'the mean of per-run averages and p95 is the 95th percentile of per-run p95 values.',
  );
  lines.push('');
  lines.push('## Interpretation');
  lines.push('');
  const interpretation = [];
  if (summary.frame.fpsMin === null) {
    interpretation.push('No completed runs, so no frame numbers are available.');
  } else if (summary.frame.fpsMin >= 55) {
    interpretation.push(
      `Frame pacing held up under ${workers} parallel headless workers: the worst per-run average fps was ${fmt(summary.frame.fpsMin, 1)} and the worst single frame cost ${fmt(summary.frame.max)} ms.`,
    );
  } else {
    interpretation.push(
      `fps dipped to ${fmt(summary.frame.fpsMin, 1)} under ${workers} parallel headless workers (median ${fmt(summary.frame.fpsMedian, 1)}, worst single frame ${fmt(summary.frame.max)} ms). That is below the smooth 60 fps target and worth quantifying: this VM renders headless with software rasterization while two pages share the CPU.`,
    );
  }
  if (summary.heap.slopeMbPerHundredRuns === null) {
    interpretation.push('Heap samples were unavailable (performance.memory missing), so no leak signal could be computed.');
  } else if (summary.heap.slopeMbPerHundredRuns < 2) {
    interpretation.push(
      `Heap shows no upward growth signal: the linear fit moves ${fmt(summary.heap.slopeMbPerHundredRuns)} MB per 100 runs, and first versus last quartile means at results are ${fmtMb(summary.heap.firstResultsMean)} and ${fmtMb(summary.heap.lastResultsMean)}.`,
    );
  } else {
    interpretation.push(
      `Heap moved ${fmt(summary.heap.slopeMbPerHundredRuns)} MB per 100 runs (first quartile mean at results ${fmtMb(summary.heap.firstResultsMean)}, last quartile mean ${fmtMb(summary.heap.lastResultsMean)}). That is a measurable upward trend, not proof of a leak, but it should be watched on a long booth day.`,
    );
  }
  interpretation.push(
    `Console errors and pageerrors across all ${runs} runs: ${summary.totalConsoleErrors}. Failed runs: ${failedCount}. Fast-run board pollution detected by the IndexedDB probes: ${summary.board.untouchedCount === completedCount ? 'none' : `${completedCount - summary.board.untouchedCount} runs`}.`,
  );
  interpretation.push(
    `Caveats: these numbers come from headless Chromium on a ${machine.vcpus} vCPU VM with software rendering, ${workers} pages in parallel, and 4x time compression. Booth hardware, a real display and one player at a time will behave differently, so treat this as an endurance and correctness proof, not a frame-rate prediction for the booth.`,
  );
  lines.push(interpretation.join(' '));
  lines.push('');
  return lines.join('\n');
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  console.log(`soak: ${options.runs} runs, ${options.workers} workers, production build on ${BASE_URL}`);
  const startedAt = Date.now();
  const server = await startPreview();
  let browser = null;
  let chromiumVersion = 'unknown';
  const results = [];
  try {
    browser = await chromium.launch({ headless: true, args: ['--enable-precise-memory-info'] });
    chromiumVersion = browser.version();
    const contexts = [];
    for (let i = 0; i < options.workers; i += 1) {
      contexts.push(await browser.newContext());
    }
    const assignments = [];
    for (let i = 0; i < options.workers; i += 1) {
      assignments.push([]);
    }
    for (let runIndex = 0; runIndex < options.runs; runIndex += 1) {
      assignments[runIndex % options.workers].push(runIndex);
    }
    const completed = { count: 0 };
    await Promise.all(
      contexts.map((context, workerIndex) => runWorker(context, assignments[workerIndex], options, results, completed)),
    );
  } finally {
    if (browser !== null) {
      await browser.close().catch(() => undefined);
    }
    await stopPreview(server);
  }

  // Keep the report in run order regardless of worker interleaving.
  results.sort((a, b) => a.run - b.run);
  const summary = summarize(results, options, Date.now() - startedAt, chromiumVersion);
  const report = buildReport(summary);
  await writeFile(REPORT_PATH, report, 'utf8');

  console.log('');
  console.log(`soak: ${summary.completed.length}/${options.runs} runs passed, ${summary.failed.length} failed`);
  console.log(`soak: console errors total: ${summary.totalConsoleErrors}`);
  console.log(`soak: frame p50/p95/max: ${fmt(summary.frame.p50)}/${fmt(summary.frame.p95)}/${fmt(summary.frame.max)} ms, fps min ${fmt(summary.frame.fpsMin, 1)}`);
  console.log(`soak: heap slope ${fmt(summary.heap.slopeMbPerHundredRuns)} MB per 100 runs`);
  console.log(`soak: report written to ${path.relative(ROOT, REPORT_PATH)}`);
  if (summary.failed.length > 0 || summary.totalConsoleErrors > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(`soak: fatal: ${error instanceof Error ? error.stack : String(error)}`);
  process.exit(1);
});
