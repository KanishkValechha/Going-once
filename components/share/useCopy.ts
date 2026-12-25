import { useState } from 'react';
import { toast } from 'sonner';

/** Copies a link, and says so for a moment on whatever button did it. */
export function useCopy(url: string) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Browsers inside other apps often block this, with an error only a developer could read.
      toast.error('This browser won’t copy. Send it with an app instead.');
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return { copied, copy };
}
