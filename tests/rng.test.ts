import { describe, expect, it } from 'vitest';
import { createRng } from '../src/engine/rng';

describe('createRng', () => {
  it('produces the same sequence for the same seed', () => {
    const first = createRng(12345);
    const second = createRng(12345);
    const firstValues = Array.from({ length: 50 }, () => first.next());
    const secondValues = Array.from({ length: 50 }, () => second.next());
    expect(firstValues).toEqual(secondValues);
  });

  it('produces different sequences for different seeds', () => {
    const first = createRng(1);
    const second = createRng(2);
    expect(first.next()).not.toBe(second.next());
  });

  it('keeps next within the unit interval', () => {
    const rng = createRng(99);
    for (let i = 0; i < 500; i += 1) {
      const value = rng.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('keeps range within the requested bounds', () => {
    const rng = createRng(7);
    for (let i = 0; i < 200; i += 1) {
      const value = rng.range(-2.5, 4.5);
      expect(value).toBeGreaterThanOrEqual(-2.5);
      expect(value).toBeLessThan(4.5);
    }
  });

  it('covers the half-open interval for int', () => {
    const rng = createRng(42);
    const seen = new Set<number>();
    for (let i = 0; i < 300; i += 1) {
      const value = rng.int(1, 4);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThan(4);
      seen.add(value);
    }
    expect(seen.size).toBe(3);
  });

  it('returns the lower bound for an empty int range', () => {
    const rng = createRng(1);
    expect(rng.int(5, 5)).toBe(5);
  });

  it('picks from a list and rejects empty lists', () => {
    const rng = createRng(11);
    const items = ['a', 'b', 'c'];
    for (let i = 0; i < 50; i += 1) {
      expect(items).toContain(rng.pick(items));
    }
    expect(() => rng.pick([])).toThrow('Cannot pick from an empty list');
  });
});
