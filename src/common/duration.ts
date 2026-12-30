/**
 * Parse a short duration such as "7d", "12h", "30m" or "45s" into
 * milliseconds. Anything unparseable falls back to 7 days (the JWT default).
 */
export function parseDurationMs(value: string): number {
  const match = /^(\d+)\s*([smhd])$/.exec(String(value || '').trim());
  if (!match) {
    return 7 * 24 * 60 * 60 * 1000;
  }
  const amount = parseInt(match[1], 10);
  const factor = { s: 1000, m: 60000, h: 3600000, d: 86400000 }[match[2]];
  return amount * factor;
}
