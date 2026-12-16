const PIN_LENGTH = 4;
const SALT_BYTES = 16;

export interface PinCredentials {
  readonly pinHash: string;
  readonly pinSalt: string;
}

function bytesToHex(bytes: Uint8Array): string {
  let output = '';
  for (const byte of bytes) {
    output += byte.toString(16).padStart(2, '0');
  }
  return output;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) {
    diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return diff === 0;
}

export function isValidPin(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

export function generateSalt(): string {
  const bytes = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function verifyPin(pin: string, salt: string, expectedHash: string): Promise<boolean> {
  if (!isValidPin(pin)) {
    return false;
  }
  const actual = await hashPin(pin, salt);
  return constantTimeEqual(actual, expectedHash);
}

export async function createPinCredentials(pin: string): Promise<PinCredentials> {
  if (!isValidPin(pin)) {
    throw new Error('PIN must be four digits');
  }
  const pinSalt = generateSalt();
  const pinHash = await hashPin(pin, pinSalt);
  return { pinHash, pinSalt };
}
