'use client';

import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { attempt } from '@/helpers/errors';

/** Passes this page on: the phone's share sheet, or a copied link where there isn't one. */
export function ShareButton({ name, className }: { name: string; className?: string }) {
  async function share() {
    const url = window.location.href;
    if ('share' in navigator) {
      // Closing the share sheet rejects too, and needs no message.
      await navigator.share({ title: name, text: `Follow ${name} live`, url }).catch(() => {});
      return;
    }
    if (await attempt(() => navigator.clipboard.writeText(url), 'Could not copy. Copy the address bar instead.')) {
      toast.success('Link copied');
    }
  }
  return (
    <Button variant="on-court" onClick={() => void share()} className={className}>
      Share
    </Button>
  );
}
