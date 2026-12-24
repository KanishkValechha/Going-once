'use client';

import { useState, type CSSProperties } from 'react';
import { useQuery } from 'convex/react';
import { ChevronRight } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { RosterSheet } from '@/components/auction/RosterSheet';
import { TeamBib } from '@/components/teams/TeamBib';
import { Spinner } from '@/components/ui/spinner';
import { formatAmount } from '@/helpers/format';
import { cn } from '@/lib/utils';

/**
 * Every squad with its size and points left. Tap one to see who it signed.
 * `stage` scales it up on very large screens, next to the auction stage.
 */
export function LiveSquads({ token, stage = false }: { token: string; stage?: boolean }) {
  const board = useQuery(api.auction.liveBoard, { token });
  const [openId, setOpenId] = useState<string | null>(null);

  if (board === undefined) return <Spinner label="Loading squads" />;
  if (!board.valid) return null;

  // Seven squads or more get tighter rows, so a projector still shows every one of them.
  const roomy = stage && board.teams.length <= 6;
  const open = board.teams.find((t) => t._id === openId) ?? null;

  return (
    <>
      <ul className="ruled" style={{ '--squads': board.teams.length } as CSSProperties}>
        {board.teams.map((t) => (
          <li key={t._id}>
            <button
              type="button"
              onClick={() => setOpenId(t._id)}
              className={cn(
                'flex min-h-16 w-full items-center gap-3 ruled-row py-2.5 text-left transition-colors -outline-offset-3 hover:bg-court-tint',
                roomy && '2xl:min-h-24 2xl:gap-4',
                // The window without the header and the title, shared out. The list is zoomed 1.4 times there.
                stage && 'tv:min-h-[min(6rem,calc((100dvh-14rem)/var(--squads)/1.4))] tv:py-1',
              )}
            >
              <TeamBib
                id={t._id}
                name={t.name}
                className={cn(roomy && '2xl:size-14 2xl:rounded-lg 2xl:pt-1.5 2xl:text-lg')}
              />
              <span className="min-w-0 flex-1">
                <span className={cn('block truncate leading-tight font-semibold lg:text-lg', roomy && '2xl:text-2xl')}>
                  {t.name}
                </span>
                <SquadFill won={t.playersWon} size={board.rosterSize} />
              </span>
              <span className="shrink-0 text-right">
                <span className={cn('figure block text-xl lg:text-2xl', roomy && '2xl:text-4xl')}>
                  {formatAmount(t.remainingBudget)}
                </span>
                <span className="block text-[0.8125rem] text-muted-foreground">points left</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <RosterSheet
        rosterSize={board.rosterSize}
        onClose={() => setOpenId(null)}
        team={
          open && {
            id: open._id,
            name: open.name,
            remainingBudget: open.remainingBudget,
            members: open.roster.map((p) => ({ name: p.name, price: p.soldPrice })),
          }
        }
      />
    </>
  );
}

function SquadFill({ won, size }: { won: number; size: number }) {
  return (
    <span className="mt-1 flex items-center gap-2 text-[0.9375rem] leading-tight text-muted-foreground tabular-nums">
      <span aria-hidden className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-2">
        <span
          className="block h-full rounded-full bg-court"
          style={{ width: `${size > 0 ? Math.min(100, (won / size) * 100) : 0}%` }}
        />
      </span>
      {won}/{size}
      <span className="sr-only">players</span>
    </span>
  );
}
