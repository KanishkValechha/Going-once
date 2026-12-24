/** Build the distributable view-only live URL for a tournament's viewer token. */
export function buildLiveUrl(token: string, origin?: string): string {
  const base = origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base}/live?token=${encodeURIComponent(token)}`;
}

/** Build the shareable sign-up URL for a tournament's registration form. */
export function buildRegisterUrl(token: string): string {
  const base = typeof window !== 'undefined' ? window.location.origin : '';
  return `${base}/register?token=${encodeURIComponent(token)}`;
}
