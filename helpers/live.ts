/** Build the distributable view-only live URL for a tournament's viewer token. `table` opens it on the table. */
export function buildLiveUrl(token: string, view?: 'table'): string {
  const base = typeof window !== 'undefined' ? window.location.origin : '';
  return `${base}/live?token=${encodeURIComponent(token)}${view ? `&view=${view}` : ''}`;
}
