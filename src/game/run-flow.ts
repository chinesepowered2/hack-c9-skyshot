import type { DrillId, RunState } from '../engine/scenes';
import { DRILL_ORDER } from '../engine/scenes';

export type DrillEndTransition = 'intro' | 'results';

export interface DrillInstruction {
  readonly name: string;
  readonly line: string;
}

export const DRILL_INSTRUCTIONS: Record<DrillId, DrillInstruction> = {
  flick: {
    name: 'Flick',
    line: 'Click the orbs as fast as you can',
  },
  reaction: {
    name: 'Reaction',
    line: 'Wait for the flash, then click',
  },
  track: {
    name: 'Track',
    line: 'Hold the button on the orb',
  },
};

export function drillAt(index: number): DrillId {
  const safe = Number.isFinite(index) ? Math.floor(index) : 0;
  const drill = DRILL_ORDER[safe];
  if (drill === undefined) {
    throw new Error(`Unknown drill index: ${index}`);
  }
  return drill;
}

export function drillInstruction(index: number): DrillInstruction {
  return DRILL_INSTRUCTIONS[drillAt(index)];
}

export function advanceDrillAfterEnd(run: RunState, drillElapsedMs: number): DrillEndTransition {
  const elapsed = Number.isFinite(drillElapsedMs) ? Math.max(0, drillElapsedMs) : 0;
  run.elapsedMs = Math.round(run.elapsedMs + elapsed);
  if (run.drillIndex >= DRILL_ORDER.length - 1) {
    run.drillIndex = DRILL_ORDER.length - 1;
    return 'results';
  }
  run.drillIndex += 1;
  return 'intro';
}
