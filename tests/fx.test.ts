import { describe, expect, it } from 'vitest';
import { createRng } from '../src/engine/rng';
import { createFx } from '../src/game/fx';

describe('fx pool', () => {
  it('spawns 6 to 10 sparks for a normal hit and recycles them after their lifetime', () => {
    const fx = createFx();
    const rng = createRng(12);
    fx.burst(100, 100, 24, rng, false);
    const spawned = fx.activeParticles();
    expect(spawned).toBeGreaterThanOrEqual(6);
    expect(spawned).toBeLessThanOrEqual(10);
    for (let i = 0; i < 30; i += 1) {
      fx.update(0.016);
    }
    expect(fx.activeParticles()).toBe(0);
  });

  it('spawns a brighter burst for milestones and clears all state', () => {
    const fx = createFx();
    fx.burst(50, 50, 20, createRng(5), true);
    expect(fx.activeParticles()).toBeGreaterThanOrEqual(12);
    fx.addShake(4.5);
    expect(fx.shakeMagnitude()).toBeGreaterThan(0);
    fx.clear();
    expect(fx.activeParticles()).toBe(0);
    expect(fx.shakeMagnitude()).toBe(0);
    expect(fx.shakeX()).toBe(0);
    expect(fx.shakeY()).toBe(0);
  });

  it('decays shake quickly', () => {
    const fx = createFx();
    fx.addShake(2);
    fx.update(0.05);
    expect(fx.shakeMagnitude()).toBeLessThan(2);
    for (let i = 0; i < 20; i += 1) {
      fx.update(0.05);
    }
    expect(fx.shakeMagnitude()).toBe(0);
  });
});
