import { describe, expect, it } from 'vitest';
import {
  createPinCredentials,
  generateSalt,
  hashPin,
  isValidPin,
  verifyPin,
} from '../src/operator/pin';

describe('operator PIN hashing', () => {
  it('validates four-digit PINs only', () => {
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('0000')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('12345')).toBe(false);
    expect(isValidPin('12a4')).toBe(false);
    expect(isValidPin(' 1234')).toBe(false);
  });

  it('generates hex salts with random bytes', () => {
    const first = generateSalt();
    const second = generateSalt();
    expect(first).toMatch(/^[0-9a-f]{32}$/);
    expect(second).toMatch(/^[0-9a-f]{32}$/);
    expect(first).not.toBe(second);
  });

  it('hashes and verifies a PIN roundtrip', async () => {
    const credentials = await createPinCredentials('4821');
    expect(credentials.pinHash).toMatch(/^[0-9a-f]{64}$/);
    expect(credentials.pinSalt).toMatch(/^[0-9a-f]{32}$/);
    expect(await verifyPin('4821', credentials.pinSalt, credentials.pinHash)).toBe(true);
    expect(await verifyPin('4822', credentials.pinSalt, credentials.pinHash)).toBe(false);
  });

  it('salts the same PIN differently', async () => {
    const first = await createPinCredentials('4821');
    const second = await createPinCredentials('4821');
    expect(first.pinSalt).not.toBe(second.pinSalt);
    expect(first.pinHash).not.toBe(second.pinHash);
    expect(await hashPin('4821', first.pinSalt)).toBe(first.pinHash);
  });

  it('rejects invalid PINs when creating credentials', async () => {
    await expect(createPinCredentials('12')).rejects.toThrow('PIN must be four digits');
  });
});
