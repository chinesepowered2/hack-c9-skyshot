const MAX_SEED = 0xffffffff;

export function parseSeedParam(search: string): number | null {
  const raw = new URLSearchParams(search).get('seed');
  if (raw === null || !/^\d+$/.test(raw)) {
    return null;
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_SEED) {
    return null;
  }
  return value;
}

export function randomSeed(): number {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  const value = values[0];
  if (value === undefined) {
    throw new Error('crypto.getRandomValues returned no values');
  }
  return value;
}

export function formatSeed(seed: number): string {
  return `seed ${seed.toString(16).toUpperCase().padStart(8, '0')}`;
}
