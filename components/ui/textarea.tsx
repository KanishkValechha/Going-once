import * as React from 'react';

import { cn } from '@/lib/utils';

/** Matches <Input>, for answers longer than a line. Grows with its text where the browser can. */
function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'block field-sizing-content min-h-24 w-full min-w-0 resize-y rounded-lg border border-input bg-surface p-3 text-base transition-colors',
        'placeholder:text-muted-foreground',
        'focus-visible:border-court focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-court',
        'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-surface-2 disabled:text-muted-foreground',
        'aria-invalid:border-destructive',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
