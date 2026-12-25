'use client';

import { useEffect, useRef, useState } from 'react';

/** Opens the phone's share sheet, or copies the address where there isn't one. If neither works, shows it to copy by hand. */
export function Share({ className, fieldClassName }: { className: string; fieldClassName: string }) {
  const [said, setSaid] = useState<'' | 'copied' | 'failed'>('');

  const clear = useRef(0);
  useEffect(() => () => window.clearTimeout(clear.current), []);

  async function share() {
    const url = `${window.location.origin}/`;
    if (navigator.share && window.matchMedia('(hover: none)').matches) {
      // Closing the sheet without picking anything is not an error.
      const failed = await navigator.share({ title: 'Going Once', url }).then(
        () => false,
        (e: unknown) => !(e instanceof DOMException && e.name === 'AbortError'),
      );
      if (!failed) return;
    }
    const copied = await navigator.clipboard?.writeText(url).then(
      () => true,
      () => false,
    );
    setSaid(copied ? 'copied' : 'failed');
    window.clearTimeout(clear.current);
    if (copied) clear.current = window.setTimeout(() => setSaid(''), 4000);
  }

  if (said === 'failed') {
    return (
      <label className={fieldClassName}>
        Copy this link
        {/* Already selected, so one shortcut or a long press copies it. */}
        <input readOnly autoFocus value={`${window.location.origin}/`} onFocus={(e) => e.target.select()} />
      </label>
    );
  }
  return (
    <>
      <button type="button" className={className} onClick={share}>
        {said === 'copied' ? 'Link copied' : 'Share this page'}
      </button>
      <span className="sr-only" aria-live="polite">
        {said === 'copied' ? 'Link copied' : ''}
      </span>
    </>
  );
}
