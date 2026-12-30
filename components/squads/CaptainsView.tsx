'use client';

import { useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ChevronRight, Crown } from 'lucide-react';
import { captainOf } from '@/convex/lib/captains';
import { playerMinBid } from '@/convex/lib/budget';
import type { Id, PlayerWithImage } from '@/types';
import { ChooseCaptain } from '@/components/squads/ChooseCaptain';
import { PlayerSheet } from '@/components/squads/PlayerSheet';
import { useTournament } from '@/components/shell/TournamentContext';
import { TeamBib } from '@/components/teams/TeamBib';
import { AvatarImage } from '@/components/ui/avatar-image';
import { Button } from '@/components/ui/button';
import { DialogContent } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { FormDialog } from '@/components/ui/form-dialog';
import { formatAmount } from '@/helpers/format';

/** Who leads each team, who is still waiting for the auction, and which teams have nobody yet. */
export function CaptainsView({ players }: { players: PlayerWithImage[] }) {
  const { teams, tournament } = useTournament();
  const [openId, setOpenId] = useState<Id<'players'> | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [forTeam, setForTeam] = useState<Id<'teams'> | null>(null);
  const [timesOpened, setTimesOpened] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  if (teams.length === 0 || players.length === 0) {
    return (
      <EmptyState
        icon={Crown}
        title="No captains yet"
        body={`Add ${players.length === 0 ? 'players' : 'teams'} first, then choose who leads each team.`}
      />
    );
  }

  const rows = teams.map((team) => ({ team, captain: captainOf(players, team._id) }));
  const leading = rows.filter((r) => r.captain).length;
  const waiting = players.filter((p) => p.isCaptain && p.status !== 'sold');
  // Only in older tournaments: their team was removed, or it has another captain too.
  const astray = players.filter((p) => p.isCaptain && p.status === 'sold' && !rows.some((r) => r.captain === p));

  function choose(button: HTMLButtonElement, teamId: Id<'teams'> | null) {
    opener.current = button;
    setForTeam(teamId);
    setTimesOpened((n) => n + 1);
    setChoosing(true);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-xl">
          <h2 ref={heading} tabIndex={-1} className="heading text-xl outline-none">
            {leading} of {teams.length} teams have a captain
          </h2>
          <p className="mt-1 text-muted-foreground">
            {leading < teams.length
              ? 'Give a captain to a team yourself, or let teams bid for them.'
              : 'To swap one, tap their team and untick Captain. Then choose someone else.'}
          </p>
        </div>
        {leading < teams.length && (
          <Button onClick={(e) => choose(e.currentTarget, null)}>
            <Crown /> Choose a captain
          </Button>
        )}
      </div>

      <div className="ruled">
        {rows.map(({ team, captain }) => (
          <Row
            key={team._id}
            icon={<TeamBib id={team._id} name={team.name} />}
            title={team.name}
            note={captain ? captain.name : 'No captain yet'}
            onClick={(e) => (captain ? setOpenId(captain._id) : choose(e.currentTarget, team._id))}
          >
            {captain ? (
              <span className="figure text-lg">{captain.soldPrice ? formatAmount(captain.soldPrice) : 'Free'}</span>
            ) : (
              <span className="font-semibold text-court">Choose</span>
            )}
          </Row>
        ))}
        {astray.map((p) => (
          <Row
            key={p._id}
            icon={<AvatarImage src={p.imageUrl} name={p.name} />}
            title={p.name}
            note={
              teams.some((t) => t._id === p.soldToTeamId) ? 'Their team has another captain' : 'Their team was removed'
            }
            onClick={() => setOpenId(p._id)}
          />
        ))}
      </div>

      {waiting.length > 0 && (
        <section>
          <h3 className="heading mb-3 text-lg">Waiting for the auction</h3>
          <div className="ruled">
            {waiting.map((p) => (
              <Row
                key={p._id}
                icon={<AvatarImage src={p.imageUrl} name={p.name} />}
                title={p.name}
                note={`Bidding opens at ${formatAmount(playerMinBid(tournament, p))}`}
                onClick={() => setOpenId(p._id)}
              />
            ))}
          </div>
        </section>
      )}

      <PlayerSheet players={players} openId={openId} onClose={() => setOpenId(null)} />
      <FormDialog open={choosing} onOpenChange={setChoosing}>
        <DialogContent
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            // The button is gone once every team has a captain.
            (opener.current?.isConnected ? opener : heading).current?.focus();
          }}
        >
          {/* The key makes it start over, even when it is opened again while still closing. */}
          <ChooseCaptain key={timesOpened} players={players} forTeam={forTeam} onClose={() => setChoosing(false)} />
        </DialogContent>
      </FormDialog>
    </div>
  );
}

function Row({
  icon,
  title,
  note,
  onClick,
  children,
}: {
  icon: ReactNode;
  title: string;
  note: string;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-16 w-full items-center gap-3 ruled-row py-2.5 text-left transition-colors -outline-offset-3 hover:bg-court-tint"
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        <span className="block truncate text-[0.9375rem] text-muted-foreground">{note}</span>
      </span>
      {children}
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  );
}
