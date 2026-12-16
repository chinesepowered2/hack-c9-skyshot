import { describe, expect, it } from 'vitest';
import { formatSeed, parseSeedParam, randomSeed } from '../src/engine/seed';

describe('parseSeedParam', () => {
  it('reads a numeric seed from the query string', () => {
    expect(parseSeedParam('?seed=123')).toBe(123);
    expect(parseSeedParam('?foo=1&seed=42')).toBe(42);
    expect(parseSeedParam('?seed=0')).toBe(0);
    expect(parseSeedParam('?seed=4294967295')).toBe(4294967295);
  });

  it('rejects missing or invalid seeds', () => {
    expect(parseSeedParam('')).toBeNull();
    expect(parseSeedParam('?seed=')).toBeNull();
    expect(parseSeedParam('?seed=abc')).toBeNull();
    expect(parseSeedParam('?seed=-1')).toBeNull();
    expect(parseSeedParam('?seed=1.5')).toBeNull();
    expect(parseSeedParam('?seed=4294967296')).toBeNull();
  });
});

describe('randomSeed', () => {
  it('returns an unsigned 32-bit integer', () => {
    for (let i = 0; i < 20; i += 1) {
      const seed = randomSeed();
      expect(Number.isInteger(seed)).toBe(true);
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThanOrEqual(4294967295);
    }
  });
});

describe('formatSeed', () => {
  it('formats a seed as uppercase hex', () => {
    expect(formatSeed(0x1a2b)).toBe('seed 00001A2B');
    expect(formatSeed(0xffffffff)).toBe('seed FFFFFFFF');
  });
});
