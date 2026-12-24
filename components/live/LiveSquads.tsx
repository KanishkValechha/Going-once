'use client';

import { useState } from 'react';
import { useQuery } from 'convex/react';
import { ChevronRight } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { RosterSheet } from '@/components/auction/RosterSheet';
import { TeamBib } from '@/components/teams/TeamBib';
import { Card } from '@/components/ui/card';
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

  const open = board.teams.find((t) => t._id === openId) ?? null;

  return (
    <>
      <Card className="overflow-hidden">
        <ul className="divide-y divide-border">
          {board.teams.map((t) => (
            <li key={t._id}>
              <button
                type="button"
                onClick={() => setOpenId(t._id)}
                className={cn(
                  'flex min-h-16 w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-court-tint sm:px-4',
                  stage && '2xl:min-h-24 2xl:gap-4',
                )}
              >
                <TeamBib
                  id={t._id}
                  name={t.name}
                  className={cn(stage && '2xl:size-14 2xl:rounded-lg 2xl:pt-1.5 2xl:text-lg')}
                />
                <span className="min-w-0 flex-1">
                  <span className={cn('block truncate font-semibold lg:text-lg', stage && '2xl:text-2xl')}>
                    {t.name}
                  </span>
                  <SquadFill won={t.playersWon} size={board.rosterSize} />
                </span>
                <span className="shrink-0 text-right">
                  <span className={cn('figure block text-xl lg:text-2xl', stage && '2xl:text-4xl')}>
                    {formatAmount(t.remainingBudget)}
                  </span>
                  <span className="block text-[0.8125rem] text-muted-foreground">points left</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </Card>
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
    <span className="mt-1 flex items-center gap-2 text-[0.9375rem] text-muted-foreground tabular-nums">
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
