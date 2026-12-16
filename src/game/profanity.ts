/**
 * Compact, non-exhaustive booth blocklist for three-letter initials.
 * Keep entries uppercase and obvious; the operator can extend later.
 */
export const BLOCKED_INITIALS: readonly string[] = [
  'ASS',
  'CUM',
  'FAG',
  'JAP',
  'NIG',
  'SEX',
  'TIT',
];

export function isBlockedInitials(initials: string): boolean {
  const normalized = initials.trim().toUpperCase();
  return BLOCKED_INITIALS.includes(normalized);
}
