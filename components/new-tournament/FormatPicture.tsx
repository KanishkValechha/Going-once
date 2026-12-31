import { RotateCcw } from 'lucide-react';
import type { TournamentFormat } from '@/types';
import { Button } from '@/components/ui/button';
import { SPORTS, type Sport } from '@/convex/lib/sports';
import { FORMAT_DESC, countMatches } from '@/helpers/tournament';
import { GroupsPicture, KnockoutPicture } from './KnockoutPicture';
import { LeaguePicture } from './LeaguePicture';
import { TEAMS } from './sampleTeams';
import { usePlay } from './usePlay';

/** How many moments each format takes to play out, and how long one lasts. */
const PACE: Record<TournamentFormat, [moments: number, everyMs: number]> = {
  round_robin: [8, 550],
  double_round_robin: [15, 320],
  single_elimination: [3, 1100],
  groups_knockout: [6, 850],
};

/** The format played out once with eight teams, and how many matches that takes. Give it the format as `key`. */
export function FormatPicture({ format, sport }: { format: TournamentFormat; sport: Sport }) {
  const { now, canReplay, replay } = usePlay(...PACE[format]);
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col justify-center lg:gap-8">
      <svg aria-hidden viewBox="0 0 360 200" className="max-lg:max-h-[min(14rem,25dvh)]">
        {format === 'round_robin' && <LeaguePicture legs={1} now={now} winPoints={SPORTS[sport].winPoints} />}
        {format === 'double_round_robin' && <LeaguePicture legs={2} now={now} winPoints={SPORTS[sport].winPoints} />}
        {format === 'single_elimination' && <KnockoutPicture now={now} />}
        {format === 'groups_knockout' && <GroupsPicture now={now} />}
      </svg>
      <div className="flex min-h-11 items-center gap-3">
        <p aria-live="polite" className="flex flex-1 items-center gap-3">
          <span className="figure text-4xl lg:text-7xl">{countMatches(format, TEAMS.length, 2, 2)}</span>
          <span className="leading-tight lg:text-xl">
            <span className="font-semibold">matches with {TEAMS.length} teams</span>
            <span className="block text-[0.9375rem] text-white/90 lg:hidden">{FORMAT_DESC[format]}</span>
          </span>
        </p>
        {/* Keeps its place, so nothing moves when the picture is over. */}
        <Button
          variant="court-ghost"
          size="icon"
          aria-label="Play again"
          title="Play again"
          onClick={replay}
          className={canReplay ? undefined : 'invisible'}
        >
          <RotateCcw className="size-5" />
        </Button>
      </div>
    </div>
  );
}
