import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

/**
 * `ball` is the yellow button: at most one per screen, for the single next
 * action. `default` (court blue) is every other primary action.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold transition-[background-color,border-color,transform] duration-150 active:translate-y-px disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[1.15em]",
  {
    variants: {
      variant: {
        'default': 'bg-court text-white hover:bg-court-deep disabled:bg-surface-2 disabled:text-muted-foreground',
        'ball': 'bg-ball text-ink hover:bg-ball-deep disabled:bg-surface-2 disabled:text-muted-foreground',
        'secondary':
          'border border-input bg-surface text-foreground hover:bg-surface-2/60 disabled:border-transparent disabled:bg-surface-2 disabled:text-muted-foreground',
        'destructive':
          'bg-destructive text-white hover:bg-destructive/90 disabled:bg-surface-2 disabled:text-muted-foreground',
        'destructive-quiet':
          'text-destructive hover:bg-destructive-tint disabled:bg-surface-2 disabled:text-muted-foreground',
        'ghost': 'text-muted-foreground hover:bg-surface-2 hover:text-foreground disabled:bg-surface-2',
        /** Outlined, for blue court panels. */
        'on-court':
          'border-2 border-white text-white hover:bg-white/16 disabled:border-transparent disabled:bg-court-deep disabled:text-white/80',
        /** Quiet, for the blue header. */
        'court-ghost': 'text-white hover:bg-white/16',
        'link': 'h-auto! px-0! text-court underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-11 px-4 text-base',
        sm: 'h-9 px-3 text-[0.9375rem]',
        lg: 'h-13 px-5 text-lg',
        xl: 'h-16 px-7 text-xl font-bold',
        icon: 'size-11',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  type,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      data-slot="button"
      type={asChild ? type : (type ?? 'button')}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
