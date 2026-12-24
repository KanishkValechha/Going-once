import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm px-2 py-0.5 text-[0.8125rem] leading-5 font-semibold [&>svg]:size-3.5',
  {
    variants: {
      variant: {
        'neutral': 'bg-surface-2 text-muted-foreground',
        'accent': 'bg-ball text-ink',
        'court': 'bg-court-tint text-court',
        'positive': 'bg-positive-tint text-positive',
        'destructive': 'bg-destructive-tint text-destructive',
        'warning': 'bg-warning-tint text-warning',
        'live': 'bg-live text-white',
        /** Red on blue is hard to read, so on a court panel the badge flips to white. */
        'live-court': 'bg-white text-live',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

function Badge({ className, variant, ...props }: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

/** Red "Live" pill with a blinking dot. Only for something happening right now. */
function LiveBadge({
  children = 'Live',
  onCourt = false,
  className,
}: {
  children?: React.ReactNode;
  onCourt?: boolean;
  className?: string;
}) {
  return (
    <Badge variant={onCourt ? 'live-court' : 'live'} className={className}>
      <span className={cn('size-1.5 animate-blink rounded-full', onCourt ? 'bg-live' : 'bg-white')} aria-hidden />
      {children}
    </Badge>
  );
}

export { Badge, LiveBadge, badgeVariants };
