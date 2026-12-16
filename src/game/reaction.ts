import type { Rng } from '../engine/rng';

export const REACTION_DURATION_MS = 20_000;
export const REACTION_WAIT_MIN_MS = 800;
export const REACTION_WAIT_MAX_MS = 2200;
export const REACTION_FEEDBACK_MS = 700;
export const REACTION_EARLY_FLASH_MS = 650;
export const REACTION_FLASH_TIMEOUT_MS = 2000;
export const REACTION_TARGET_RADIUS = 0.07;
export const REACTION_TARGET_MARGIN_X = 0.14;
export const REACTION_TARGET_MARGIN_TOP = 0.24;
export const REACTION_TARGET_MARGIN_BOTTOM = 0.18;

export interface ReactionTarget {
  readonly nx: number;
  readonly ny: number;
  readonly r: number;
}

/**
 * Seed-derived wait before the flash. Uniform between the min and max bounds so
 * the player cannot learn a rhythm or count down to the flash.
 */
export function nextReactionWaitMs(rng: Rng): number {
  return rng.range(REACTION_WAIT_MIN_MS, REACTION_WAIT_MAX_MS);
}

export function pickReactionTarget(rng: Rng): ReactionTarget {
  const nx = rng.range(REACTION_TARGET_MARGIN_X, 1 - REACTION_TARGET_MARGIN_X);
  const ny = rng.range(REACTION_TARGET_MARGIN_TOP, 1 - REACTION_TARGET_MARGIN_BOTTOM);
  return { nx, ny, r: REACTION_TARGET_RADIUS };
}
