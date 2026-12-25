'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

/** Copies a link, and says so for a moment, out loud too for screen readers. */
export function CopyLinkButton({ url }: { url: string }) {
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

  return (
    <>
      <Button variant="secondary" onClick={() => void copy()}>
        {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy link'}
      </Button>
      <span role="status" className="sr-only">
        {copied && 'Link copied'}
      </span>
    </>
  );
}
