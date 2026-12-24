'use client';

import { Trophy } from 'lucide-react';
import { CourtLines } from '@/components/brand/CourtLines';
import { TeamBib } from '@/components/teams/TeamBib';

/** Shown wherever the final result is: the one celebration in the app. */
export function ChampionBanner({ id, name }: { id?: string; name: string }) {
  return (
    <div className="court animate-rise rounded-xl px-5 py-7 sm:px-8 sm:py-9">
      <CourtLines variant="centre" />
      <p className="flex items-center gap-2 text-lg font-semibold text-white/90">
        <Trophy className="size-5 text-ball" aria-hidden /> Champions
      </p>
      <div className="mt-3 flex items-center gap-4">
        <TeamBib id={id} name={name} size="lg" />
        <p className="display min-w-0 text-3xl break-words text-ball sm:text-5xl">{name}</p>
      </div>
    </div>
  );
}
