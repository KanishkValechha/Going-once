'use client';

import * as React from 'react';

import { cn } from '@/lib/utils';

export type SegmentedOption<T extends string> = { value: T; label: React.ReactNode; count?: number };

/**
 * Switches between a few views of the same screen. For anything that deserves
 * its own URL, use navigation links instead. Scrolls sideways if it runs out
 * of room.
 */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  onCourt = false,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  /** Accessible name for the group. */
  label: string;
  /** For use on a blue panel. */
  onCourt?: boolean;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'no-scrollbar flex w-full gap-1 overflow-x-auto rounded-lg p-1 sm:w-fit',
        onCourt ? 'bg-court-deep' : 'bg-surface-2',
        className,
      )}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'flex h-11 flex-1 items-center justify-center gap-1.5 rounded-sm px-3 font-semibold whitespace-nowrap transition-colors sm:flex-none sm:px-4',
              active
                ? ['bg-surface text-foreground', onCourt ? 'shadow-sm' : 'ring-2 ring-court ring-inset']
                : onCourt
                  ? 'text-white hover:bg-white/14'
                  : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={cn('tabular-nums', active ? 'text-court' : 'text-muted-foreground')}>{o.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
