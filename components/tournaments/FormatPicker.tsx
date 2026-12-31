'use client';

import { useId, type ReactNode } from 'react';
import { Kbd } from '@/components/auction/Kbd';
import type { TournamentFormat } from '@/types';
import { FORMAT_DESC, FORMAT_LABEL, FORMAT_ORDER } from '@/helpers/tournament';
import { cn } from '@/lib/utils';

/** The four competition formats as radio cards. */
export function FormatPicker({
  value,
  onChange,
  question,
}: {
  value: TournamentFormat;
  onChange: (format: TournamentFormat) => void;
  /**
   * The heading above it when it has a screen to itself. Number keys pick a format there, and a phone shows only the
   * names, because the picture beside them says the rest.
   */
  question?: ReactNode;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className={question ? undefined : 'mb-1.5 font-semibold'}>{question ?? 'Format'}</legend>
      <div className={cn('grid gap-2', question ? 'grid-cols-2 lg:grid-cols-1' : 'sm:grid-cols-2')}>
        {FORMAT_ORDER.map((f, i) => (
          <label
            key={f}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-focus-visible:outline-3 has-focus-visible:outline-court',
              value === f ? 'border-court bg-court-tint' : 'border-input bg-surface hover:border-court',
            )}
          >
            <input
              type="radio"
              name={name}
              value={f}
              checked={value === f}
              onChange={() => onChange(f)}
              className="mt-0.5 size-5 shrink-0 accent-court outline-none"
            />
            <span className="flex-1">
              <span className="block font-semibold">{FORMAT_LABEL[f]}</span>
              <span
                className={cn(
                  'block text-[0.9375rem] leading-snug text-muted-foreground',
                  question && 'max-lg:sr-only',
                )}
              >
                {FORMAT_DESC[f]}
              </span>
            </span>
            {question && <Kbd>{i + 1}</Kbd>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
