'use client';

import { LogoOne } from '@/components/brand/Logo';
import { TeamBib } from '@/components/teams/TeamBib';
import type { Champion } from '@/helpers/matches';

/** The final result, for a blue panel. The one celebration in the app, built around the 1. */
export function ChampionBanner({ id, name, how, detail }: Champion) {
  return (
    <div className="flex animate-rise items-stretch gap-4 sm:gap-7">
      <span className="flex w-[4.75rem] shrink-0 items-center justify-center rounded-2xl bg-ball text-ink sm:w-40 sm:rounded-3xl">
        <LogoOne className="h-14 sm:h-28" />
      </span>
      <div className="min-w-0 flex-1 py-0.5 sm:py-2">
        <p className="flex items-center gap-2.5 text-lg font-semibold text-white/90 sm:text-2xl">
          <TeamBib id={id} name={name} size="sm" /> Champions
        </p>
        <p className="display mt-2 text-[2.125rem] break-words text-ball sm:text-7xl">{name}</p>
        <p className="mt-2.5 text-lg leading-tight font-semibold sm:mt-4 sm:text-2xl">{how}</p>
        {detail && <p className="mt-1 text-white/90 tabular-nums sm:text-xl">{detail}</p>}
      </div>
    </div>
  );
}
