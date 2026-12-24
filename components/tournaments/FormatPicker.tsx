'use client';

import { useId } from 'react';
import type { TournamentFormat } from '@/types';
import { FORMAT_DESC, FORMAT_LABEL, FORMAT_ORDER } from '@/helpers/tournament';
import { cn } from '@/lib/utils';

/** The four competition formats as radio cards. */
export function FormatPicker({
  value,
  onChange,
  legend = 'Format',
}: {
  value: TournamentFormat;
  onChange: (format: TournamentFormat) => void;
  legend?: string;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 font-semibold">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {FORMAT_ORDER.map((f) => (
          <label
            key={f}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-focus-visible:outline-3 has-focus-visible:outline-court',
              value === f ? 'border-court bg-court-tint' : 'border-input/60 bg-surface hover:border-input',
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
            <span>
              <span className="block font-semibold">{FORMAT_LABEL[f]}</span>
              <span className="block text-[0.9375rem] leading-snug text-muted-foreground">{FORMAT_DESC[f]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
