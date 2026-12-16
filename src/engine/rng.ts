export interface Rng {
  next(): number;
  range(min: number, max: number): number;
  int(minInclusive: number, maxExclusive: number): number;
  pick<T>(items: readonly T[]): T;
}

export function createRng(seed: number): Rng {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (minInclusive, maxExclusive) => {
      if (maxExclusive <= minInclusive) {
        return minInclusive;
      }
      return minInclusive + Math.floor(next() * (maxExclusive - minInclusive));
    },
    pick: <T>(items: readonly T[]): T => {
      if (items.length === 0) {
        throw new Error('Cannot pick from an empty list');
      }
      const item = items[Math.floor(next() * items.length)];
      if (item === undefined) {
        throw new Error('Rng pick index out of range');
      }
      return item;
    },
  };
}
