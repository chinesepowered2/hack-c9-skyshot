import { describe, expect, it } from 'vitest';
import type { PointerPoint } from '../src/engine/input';
import type { Scene, SceneId } from '../src/engine/scenes';
import { createRunState, DRILL_ORDER, SceneMachine } from '../src/engine/scenes';

const SCENE_IDS: readonly SceneId[] = ['attract', 'intro', 'drill', 'results', 'initials'];

function createStubScene(id: SceneId, events: string[]): Scene {
  return {
    id,
    enter() {
      events.push(`enter:${id}`);
    },
    exit() {
      events.push(`exit:${id}`);
    },
    resize(width, height) {
      events.push(`resize:${id}:${width}x${height}`);
    },
    update(dtSeconds) {
      events.push(`update:${id}:${dtSeconds}`);
    },
    render() {
      events.push(`render:${id}`);
    },
    pointerDown(point) {
      events.push(`down:${id}:${point.x}`);
    },
    pointerMove(point) {
      events.push(`move:${id}:${point.y}`);
    },
    pointerUp(point) {
      events.push(`up:${id}:${point.timeMs}`);
    },
  };
}

function createMachine(events: string[], seedProvider: () => number): SceneMachine {
  return new SceneMachine({
    scenes: SCENE_IDS.map((id) => createStubScene(id, events)),
    seedProvider,
  });
}

describe('createRunState', () => {
  it('starts with a zeroed score and first drill', () => {
    expect(createRunState(77)).toEqual({
      seed: 77,
      drillIndex: 0,
      elapsedMs: 0,
      score: 0,
      drills: {
        flick: { hits: 0, misses: 0, totalHitTimeMs: 0, bestStreak: 0 },
        reaction: {
          hits: 0,
          misses: 0,
          totalHitTimeMs: 0,
          bestStreak: 0,
          reactionMs: [],
          falseStarts: 0,
        },
        track: {
          hits: 0,
          misses: 0,
          totalHitTimeMs: 0,
          bestStreak: 0,
          onTargetMs: 0,
          totalHeldMs: 0,
          coverage: 0,
        },
      },
    });
  });

  it('gives each run independent drill records', () => {
    const first = createRunState(1);
    const second = createRunState(1);
    first.drills.flick.hits = 7;
    expect(second.drills.flick.hits).toBe(0);
  });

  it('defines three drills in order', () => {
    expect(DRILL_ORDER).toEqual(['flick', 'reaction', 'track']);
  });
});

describe('SceneMachine', () => {
  it('starts with no active scene and enters attract with no run state', () => {
    const events: string[] = [];
    const machine = createMachine(events, () => 100);

    expect(machine.current()).toBeNull();
    machine.transition('attract');

    expect(machine.current()).toBe('attract');
    expect(machine.run()).toBeNull();
    expect(events).toEqual(['enter:attract']);
  });

  it('creates a fresh run on intro and clears it when returning to attract', () => {
    const events: string[] = [];
    let nextSeed = 111;
    const machine = createMachine(events, () => nextSeed);

    machine.transition('attract');
    machine.transition('intro');

    const firstRun = machine.run();
    expect(firstRun).not.toBeNull();
    if (firstRun === null) {
      throw new Error('expected run state');
    }
    expect(firstRun.seed).toBe(111);
    expect(firstRun.score).toBe(0);
    expect(firstRun.drillIndex).toBe(0);
    expect(firstRun.elapsedMs).toBe(0);

    firstRun.score = 420;
    firstRun.drillIndex = 1;
    firstRun.elapsedMs = 1234;

    machine.transition('drill');
    expect(machine.run()).toBe(firstRun);
    expect(machine.run()?.score).toBe(420);

    machine.transition('results');
    machine.transition('initials');
    machine.transition('attract');
    expect(machine.run()).toBeNull();

    nextSeed = 222;
    machine.transition('intro');
    const secondRun = machine.run();
    expect(secondRun).not.toBeNull();
    expect(secondRun).not.toBe(firstRun);
    expect(secondRun?.seed).toBe(222);
    expect(secondRun?.score).toBe(0);
    expect(secondRun?.drillIndex).toBe(0);
    expect(secondRun?.elapsedMs).toBe(0);
  });

  it('calls exit on the old scene before enter on the new scene', () => {
    const events: string[] = [];
    const machine = createMachine(events, () => 5);

    machine.transition('attract');
    machine.transition('intro');
    machine.transition('drill');

    expect(events).toEqual([
      'enter:attract',
      'exit:attract',
      'enter:intro',
      'exit:intro',
      'enter:drill',
    ]);
  });

  it('keeps the same run when moving between intro, drill and results', () => {
    const events: string[] = [];
    let seedCalls = 0;
    const machine = createMachine(events, () => {
      seedCalls += 1;
      return seedCalls;
    });

    machine.transition('intro');
    const run = machine.run();
    machine.transition('drill');
    machine.transition('intro');
    machine.transition('drill');
    machine.transition('results');

    expect(machine.run()).toBe(run);
    expect(seedCalls).toBe(1);
  });

  it('reports transitions with from and to ids', () => {
    const events: string[] = [];
    const transitions: string[] = [];
    const machine = new SceneMachine({
      scenes: SCENE_IDS.map((id) => createStubScene(id, events)),
      seedProvider: () => 1,
      onTransition: (from, to) => {
        transitions.push(`${from ?? 'none'}->${to}`);
      },
    });

    machine.transition('attract');
    machine.transition('intro');
    machine.transition('drill');

    expect(transitions).toEqual(['none->attract', 'attract->intro', 'intro->drill']);
  });

  it('forwards resize and replays the cached size on scene entry', () => {
    const events: string[] = [];
    const machine = createMachine(events, () => 1);

    machine.resize(800, 600);
    expect(events).toEqual([]);

    machine.transition('attract');
    expect(events).toContain('resize:attract:800x600');

    machine.resize(1024, 768);
    expect(events).toContain('resize:attract:1024x768');

    machine.transition('intro');
    expect(events).toContain('resize:intro:1024x768');
  });

  it('forwards update, render and pointer events to the active scene', () => {
    const events: string[] = [];
    const machine = createMachine(events, () => 1);
    const point: PointerPoint = { x: 10, y: 20, nx: 0.1, ny: 0.2, timeMs: 5 };

    machine.transition('attract');
    machine.update(0.5);
    machine.pointerDown(point);
    machine.pointerMove(point);
    machine.pointerUp(point);

    expect(events).toContain('update:attract:0.5');
    expect(events).toContain('down:attract:10');
    expect(events).toContain('move:attract:20');
    expect(events).toContain('up:attract:5');
  });
});
