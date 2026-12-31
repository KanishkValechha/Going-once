'use client';

import { useId, type ReactNode } from 'react';
import { Kbd } from '@/components/auction/Kbd';
import { SportIcon } from '@/components/sport/SportIcon';
import { SPORTS, SPORT_ORDER, type Sport } from '@/convex/lib/sports';
import { cn } from '@/lib/utils';

/** Which game is it? Sets the scoring, squad size, roles and court lines. */
export function SportPicker({
  value,
  onChange,
  question,
}: {
  value: Sport | null;
  onChange: (sport: Sport) => void;
  /** The heading above it when it has a screen to itself, where number keys pick a sport. */
  question?: ReactNode;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className={question ? undefined : 'mb-1.5 font-semibold'}>{question ?? 'Sport'}</legend>
      <div className="grid grid-cols-3 gap-2">
        {SPORT_ORDER.map((s, i) => (
          <label
            key={s}
            className={cn(
              'relative flex min-h-21 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border px-1 py-2 text-center leading-tight font-semibold transition-colors has-focus-visible:outline-3 has-focus-visible:outline-court',
              value === s ? 'border-court bg-court text-white' : 'border-input bg-surface hover:border-court',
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
            {question && <Kbd className={cn('absolute top-2 left-2', value === s && 'text-white')}>{i + 1}</Kbd>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
