'use client';

import { TeamBib } from '@/components/teams/TeamBib';

/** The final result, for a blue panel. The one celebration in the app. */
export function ChampionBanner({ id, name }: { id?: string; name: string }) {
  return (
    <div className="animate-rise">
      <p className="text-lg font-semibold text-white/90">Champions</p>
      <div className="mt-2 flex items-center gap-4">
        <TeamBib id={id} name={name} size="lg" className="sm:size-20 sm:rounded-xl sm:pt-2 sm:text-2xl" />
        <p className="display min-w-0 text-4xl break-words text-ball sm:text-6xl">{name}</p>
      </div>
    </div>
  );
}
