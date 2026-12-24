'use client';

import { useId } from 'react';
import { SportIcon } from '@/components/sport/SportIcon';
import { SPORTS, SPORT_ORDER, type Sport } from '@/convex/lib/sports';
import { cn } from '@/lib/utils';

/** Which game is it? Sets the scoring, squad size, roles and court lines. */
export function SportPicker({
  value,
  onChange,
  legend = 'Sport',
}: {
  value: Sport | null;
  onChange: (sport: Sport) => void;
  legend?: string;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 font-semibold">{legend}</legend>
      <div className="grid grid-cols-3 gap-2">
        {SPORT_ORDER.map((s) => (
          <label
            key={s}
            className={cn(
              'flex min-h-21 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border px-1 py-2 text-center leading-tight font-semibold transition-colors has-focus-visible:outline-3 has-focus-visible:outline-court',
              value === s ? 'border-court bg-court text-white' : 'border-input/60 bg-surface hover:border-input',
            )}
          >
            <input
              type="radio"
              name={name}
              value={s}
              checked={value === s}
              onChange={() => onChange(s)}
              className="sr-only"
            />
            <SportIcon sport={s} className={cn('size-7', value !== s && 'text-court')} />
            {SPORTS[s].label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
