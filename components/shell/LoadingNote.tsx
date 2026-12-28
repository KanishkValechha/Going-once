'use client';

import { useSyncExternalStore } from 'react';
import { createLongWait } from '@/helpers/longWait';
import { cn } from '@/lib/utils';

const wait = createLongWait();

/**
 * Goes where the content will be, under the real header and band. It says nothing until the wait is long enough to
 * notice, so a page that loads fast never flashes a message. Screen readers hear it when it appears.
 */
export function LoadingNote({ label, className }: { label: string; className?: string }) {
  const long = useSyncExternalStore(wait.subscribe, wait.isLong, () => false);
  return (
    <div role="status" className={cn('min-h-7 text-lg text-muted-foreground', className)}>
      {/* The connection notice says why nothing is loading. */}
      {long && <span className="cut-off:invisible">{label}…</span>}
    </div>
  );
}
