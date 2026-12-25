import * as React from 'react';

import { cn } from '@/lib/utils';

/** 16px text and 44px tall, so iOS doesn't zoom and thumbs don't miss. */
function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      inputMode={type === 'number' ? 'numeric' : undefined}
      className={cn(
        'flex h-11 w-full min-w-0 rounded-lg border border-input bg-surface px-3 text-base transition-colors',
        'placeholder:text-muted-foreground',
        'focus-visible:border-court focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-court',
        'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-surface-2 disabled:text-muted-foreground',
        'aria-invalid:border-destructive',
        type === 'number' && 'tabular-nums',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
