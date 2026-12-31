/** Format an auction amount/budget with thousands separators. */
export function formatAmount(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return new Intl.NumberFormat('en-US').format(n);
}

/** The first characters of a word. Plain indexing would cut an emoji in half, and half of one breaks saved pictures. */
const start = (word: string, count = 1) => [...word].slice(0, count).join('');

/**
 * A short 3-letter code for a team, derived from its name (no stored field).
 * Uses initials when the name has multiple words ("Royal Stags" → "RS"),
 * otherwise the first three letters ("Strikers" → "STR").
 */
export function teamCode(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .slice(0, 3)
      .map((w) => start(w))
      .join('')
      .toUpperCase();
  }
  return start(words[0] ?? '', 3).toUpperCase() || '?';
}

/** Initials for a person's name, e.g. "Virat Kohli" → "VK". */
export function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => start(w))
      .join('')
      .toUpperCase() || '?'
  );
}

/** A date and time in the reader's own time zone, e.g. "9 Jan 2027, 6:00 pm". */
export function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

/** The same with the time zone named, for text that gets sent to other people, e.g. "9 Jan 2027, 6:00 pm IST". */
export function formatDateTimeZone(ms: number): string {
  return new Date(ms).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

/** A 10-digit mobile number the way people read it out, e.g. "98765 43210". */
export function formatPhone(phone: string): string {
  return `${phone.slice(0, 5)} ${phone.slice(5)}`;
}

/** Format real money, as opposed to auction points, e.g. "₹1,500". */
export function formatRupees(n: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
  }).format(n);
}
