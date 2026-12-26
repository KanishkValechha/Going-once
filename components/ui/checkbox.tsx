'use client';

import * as React from 'react';
import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { CheckIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        'peer flex size-6 shrink-0 items-center justify-center rounded-sm border border-input bg-surface transition-colors',
        'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-surface-2 disabled:text-muted-foreground disabled:data-[state=checked]:border-transparent disabled:data-[state=checked]:bg-surface-2 disabled:data-[state=checked]:text-muted-foreground',
        'aria-invalid:border-destructive',
        'data-[state=checked]:border-court data-[state=checked]:bg-court data-[state=checked]:text-white',
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
        <CheckIcon className="size-4" strokeWidth={3} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
