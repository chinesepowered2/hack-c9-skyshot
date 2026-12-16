import { describe, expect, it } from 'vitest';
import type {
  DrillId,
  Scene,
  SceneId,
  SceneMachine as SceneMachineType
} from '../src/engine/scenes';
import { createRunState, SceneMachine } from '../src/engine/scenes';
import { FAST_TIME_SCALE, NORMAL_TIME_SCALE, parseTimeScale } from '../src/engine/timescale';
import {
  advanceDrillAfterEnd,
  DRILL_INSTRUCTIONS,
  drillAt,
  drillInstruction,
} from '../src/game/run-flow';

describe('run flow helpers', () => {
  it('maps drill indexes to names and one-line instructions', () => {
    expect(drillAt(0)).toBe('flick');
    expect(drillAt(1)).toBe('reaction');
    expect(drillAt(2)).toBe('track');
    expect(() => drillAt(3)).toThrow();
    expect(() => drillAt(-1)).toThrow();
    expect(drillInstruction(0)).toEqual({
      name: 'Flick',
      line: 'Click the orbs as fast as you can'
    });
    expect(drillInstruction(1)).toEqual({
      name: 'Reaction',
      line: 'Wait for the flash, then click'
    });
    expect(drillInstruction(2)).toEqual({ name: 'Track', line: 'Hold the button on the orb' });
    expect(DRILL_INSTRUCTIONS.reaction.line).toBe('Wait for the flash, then click');
  });

  it('advances drill index and accumulates elapsed time', () => {
    const run = createRunState(123);
    expect(advanceDrillAfterEnd(run, 20_000)).toBe('intro');
    expect(run.drillIndex).toBe(1);
    expect(run.elapsedMs).toBe(20_000);
    expect(advanceDrillAfterEnd(run, 20_000)).toBe('intro');
    expect(run.drillIndex).toBe(2);
    expect(run.elapsedMs).toBe(40_000);
    expect(advanceDrillAfterEnd(run, 20_000)).toBe('results');
    expect(run.drillIndex).toBe(2);
    expect(run.elapsedMs).toBe(60_000);
  });

  it('ignores invalid elapsed values when advancing', () => {
    const run = createRunState(1);
    expect(advanceDrillAfterEnd(run, Number.NaN)).toBe('intro');
    expect(run.elapsedMs).toBe(0);
    expect(advanceDrillAfterEnd(run, -500)).toBe('intro');
    expect(run.elapsedMs).toBe(0);
  });

  it('parses the debug time scale only for dev builds or seeded runs', () => {
    expect(parseTimeScale('', false)).toBe(NORMAL_TIME_SCALE);
    expect(parseTimeScale('?fast=1', false)).toBe(NORMAL_TIME_SCALE);
    expect(parseTimeScale('?fast=1&seed=7', false)).toBe(FAST_TIME_SCALE);
    expect(parseTimeScale('?fast=1', true)).toBe(FAST_TIME_SCALE);
    expect(parseTimeScale('?fast=2', true)).toBe(NORMAL_TIME_SCALE);
  });
});

interface ChoreographyLog {
  readonly transitions: string[];
  readonly enteredDrills: DrillId[];
  readonly introIndexes: number[];
  attractEntries: number;
  resultsEntries: number;
}

function createFakeChoreography(seedProvider: () => number): {
  machine: SceneMachine;
  log: ChoreographyLog;
} {
  const log: ChoreographyLog = {
    transitions: [],
    enteredDrills: [],
    introIndexes: [],
    attractEntries: 0,
    resultsEntries: 0,
  };

  const attract: Scene = {
    id: 'attract',
    enter() {
      log.attractEntries += 1;
    },
    exit() {
      // nothing to release
    },
    update() {
      // attract is static
    },
    render() {
      // render is not exercised
    },
  };

  let introMachine: SceneMachineType | null = null;
  const intro: Scene = {
    id: 'intro',
    enter(machine: SceneMachineType) {
      introMachine = machine;
      const run = machine.run();
      log.introIndexes.push(run === null ? -1 : run.drillIndex);
      elapsed = 0;
    },
    exit() {
      introMachine = null;
      elapsed = 0;
    },
    update(dtSeconds: number) {
      elapsed += dtSeconds;
      if (elapsed >= 3 && introMachine !== null) {
        introMachine.transition('drill');
      }
    },
    render() {
      // render is not exercised
    },
  };
  let elapsed = 0;
  let machineRef: SceneMachineType | null = null;

  const drill: Scene = {
    id: 'drill',
    enter(machine: SceneMachineType) {
      machineRef = machine;
      drillElapsed = 0;
      const run = machine.run();
      const index = run === null ? 0 : run.drillIndex;
      const drillId = drillAt(index);
      log.enteredDrills.push(drillId);
      isFlick = drillId === 'flick';
    },
    exit() {
      drillElapsed = 0;
      machineRef = null;
    },
    update(dtSeconds: number) {
      if (machineRef === null) {
        return;
      }
      drillElapsed += dtSeconds * 1000;
      const limit = isFlick ? 20_000 + 300 + 2_200 : 20_000;
      if (drillElapsed >= limit) {
        const run = machineRef.run();
        if (run !== null) {
          const next = advanceDrillAfterEnd(run, 20_000);
          machineRef.transition(next);
        }
      }
    },
    render() {
      // render is not exercised
    },
  };
  let drillElapsed = 0;
  let isFlick = false;

  const results: Scene = {
    id: 'results',
    enter() {
      log.resultsEntries += 1;
    },
    exit() {
      // nothing to release
    },
    update() {
      // results is static
    },
    render() {
      // render is not exercised
    },
  };

  const scenes: readonly Scene[] = [attract, intro, drill, results];
  const machine = new SceneMachine({
    scenes,
    seedProvider,
    onTransition: (_from: SceneId | null, to: SceneId) => {
      log.transitions.push(to);
    },
  });
  machine.resize(1920, 1080);
  return { machine, log };
}

function stepFor(machine: SceneMachine, seconds: number, dtSeconds = 1 / 120): void {
  const steps = Math.round(seconds / dtSeconds);
  for (let i = 0; i < steps; i += 1) {
    machine.update(dtSeconds);
  }
}

describe('three-drill run choreography', () => {
  it('runs intro, flick, intro, reaction, intro, track, results with fake clocks', () => {
    let nextSeed = 1000;
    const { machine, log } = createFakeChoreography(() => {
      nextSeed += 1;
      return nextSeed;
    });
    machine.transition('attract');
    machine.transition('intro');
    expect(machine.run()?.seed).toBe(1001);
    stepFor(machine, 3.2);
    expect(machine.current()).toBe('drill');
    stepFor(machine, 23);
    expect(machine.current()).toBe('intro');
    stepFor(machine, 3.2);
    expect(machine.current()).toBe('drill');
    stepFor(machine, 20.5);
    expect(machine.current()).toBe('intro');
    stepFor(machine, 3.2);
    expect(machine.current()).toBe('drill');
    stepFor(machine, 20.5);
    expect(machine.current()).toBe('results');

    expect(log.transitions).toEqual([
      'attract',
      'intro',
      'drill',
      'intro',
      'drill',
      'intro',
      'drill',
      'results',
    ]);
    expect(log.introIndexes).toEqual([0, 1, 2]);
    expect(log.enteredDrills).toEqual(['flick', 'reaction', 'track']);
    expect(log.resultsEntries).toBe(1);
    const run = machine.run();
    expect(run?.drillIndex).toBe(2);
    expect(run?.elapsedMs).toBe(60_000);
    expect(run?.drills.reaction.reactionMs).toEqual([]);
    expect(run?.drills.track.onTargetMs).toBe(0);
    expect(run?.drills.track.totalHeldMs).toBe(0);
  });

  it('resets every piece of run state when returning to attract', () => {
    let nextSeed = 5000;
    const { machine, log } = createFakeChoreography(() => {
      nextSeed += 10;
      return nextSeed;
    });
    machine.transition('attract');
    machine.transition('intro');
    stepFor(machine, 3.2);
    const firstRun = machine.run();
    expect(firstRun).not.toBeNull();
    if (firstRun === null) {
      return;
    }
    firstRun.score = 1234;
    firstRun.elapsedMs = 12_345;
    firstRun.drills.flick.hits = 9;
    firstRun.drills.reaction.falseStarts = 2;
    firstRun.drills.reaction.reactionMs.push(210, 305);
    firstRun.drills.track.onTargetMs = 4000;
    firstRun.drills.track.coverage = 0.5;

    machine.transition('attract');
    expect(machine.current()).toBe('attract');
    expect(machine.run()).toBeNull();
    expect(log.attractEntries).toBe(2);

    machine.transition('intro');
    const secondRun = machine.run();
    expect(secondRun).not.toBeNull();
    if (secondRun === null) {
      return;
    }
    expect(secondRun).not.toBe(firstRun);
    expect(secondRun.seed).toBe(5020);
    expect(secondRun.drillIndex).toBe(0);
    expect(secondRun.elapsedMs).toBe(0);
    expect(secondRun.score).toBe(0);
    expect(secondRun.drills.flick.hits).toBe(0);
    expect(secondRun.drills.reaction.falseStarts).toBe(0);
    expect(secondRun.drills.reaction.reactionMs).toEqual([]);
    expect(secondRun.drills.track.onTargetMs).toBe(0);
    expect(secondRun.drills.track.totalHeldMs).toBe(0);
    expect(secondRun.drills.track.coverage).toBe(0);
    stepFor(machine, 3.2);
    expect(machine.current()).toBe('drill');
    expect(log.enteredDrills).toEqual(['flick', 'flick']);
  });
});
