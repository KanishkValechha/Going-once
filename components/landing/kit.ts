'use client';

import { encode } from 'uqr';

/** Sample teams. The colours are the first three training bibs. */
export const TEAMS = [
  { name: 'Riverside Royals', short: 'Royals', code: 'RR', bg: '#ff7a1a', fg: '#0a1b3d' },
  { name: 'Hilltop Hawks', short: 'Hawks', code: 'HH', bg: '#0b7a4b', fg: '#ffffff' },
  { name: 'Strikers', short: 'Strikers', code: 'STR', bg: '#f35c9d', fg: '#0a1b3d' },
] as const;

export const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => {
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};
/** How far `n` is between two points, eased, from 0 to 1. */
export const span = (n: number, from: number, to: number) => ease((n - from) / (to - from));
export const money = (n: number) => n.toLocaleString('en-US');

/** The dark squares of a QR code that opens this site. */
export function siteCode(): boolean[][] {
  return encode(`${window.location.origin}/`, { ecc: 'L', border: 0 }).data;
}
