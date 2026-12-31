'use client';

import type { CSSProperties } from 'react';
import { inRows, SponsorBoard } from '@/components/sponsors/SponsorBoard';
import { useSponsors } from '@/components/sponsors/SponsorsProvider';
import { SPONSOR_SIZES } from '@/convex/lib/sponsors';
import { cn } from '@/lib/utils';

const ROWS = {
  large: { most: 2, height: 1.5 },
  medium: { most: 3, height: 1 },
  small: { most: 4, height: 0.7 },
};

/** Every board at once, for a picture that is saved and for the big screen between players. `--rows` is how tall it wants to be. */
export function SponsorWall({ className }: { className?: string }) {
  const sponsors = useSponsors();
  if (sponsors.length === 0) return null;
  const rows = SPONSOR_SIZES.flatMap((size) =>
    inRows(
      sponsors.filter((s) => s.size === size),
      ROWS[size].most,
    ).map((row) => ({ row, height: ROWS[size].height })),
  );
  const height = rows.reduce((sum, r) => sum + r.height, 0);
  return (
    <section
      aria-label="Sponsors"
      style={{ '--rows': height } as CSSProperties}
      className={cn('flex flex-col gap-[3px] bg-ink py-[3px]', className)}
    >
      {rows.map(({ row, height }) => (
        <ul key={row[0]._id} style={{ flexGrow: height }} className="flex min-h-0 basis-0 gap-[3px]">
          {row.map((s) => (
            <li key={s._id} className="min-w-0 flex-1">
              <SponsorBoard {...s} />
            </li>
          ))}
        </ul>
      ))}
    </section>
  );
}
