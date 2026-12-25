'use client';

import { useTeamIdentity } from '@/components/teams/TeamsProvider';
import { NEUTRAL_BIB } from '@/helpers/bibs';
import { teamCode } from '@/helpers/format';
import { cn } from '@/lib/utils';

const SIZES = {
  xs: 'size-6 text-[0.625rem] rounded-sm pt-0.5',
  sm: 'size-8 text-xs rounded-sm pt-1',
  md: 'size-10 text-sm rounded-[8px] pt-1',
  lg: 'size-14 text-lg rounded-lg pt-1.5',
  xl: 'size-20 text-2xl rounded-xl pt-2',
};

/**
 * A team's identity tile: its logo if it has one, otherwise a coloured bib with
 * its short code. Decorative, so always put the team name beside it.
 */
export function TeamBib({
  id,
  name,
  size = 'md',
  className,
}: {
  id?: string | null;
  name?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const team = useTeamIdentity(id, name);
  const label = team?.name ?? name;
  if (team?.logoUrl) {
    return (
      <img src={team.logoUrl} alt="" className={cn('shrink-0 bg-white object-cover', SIZES[size], 'pt-0', className)} />
    );
  }
  const bib = team?.bib ?? NEUTRAL_BIB;
  return (
    <span
      aria-hidden
      style={{ color: bib.fg }}
      className={cn(
        'bib figure relative isolate flex shrink-0 items-center justify-center bg-(--bib-edge-colour,transparent)',
        SIZES[size],
        className,
      )}
    >
      <span
        style={{ backgroundColor: bib.bg }}
        className="bib absolute inset-(--bib-edge,0px) -z-10 rounded-[inherit]"
      />
      {label ? teamCode(label) : '?'}
    </span>
  );
}
