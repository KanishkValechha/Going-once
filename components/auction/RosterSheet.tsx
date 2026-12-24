'use client';

import { useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { TeamBib } from '@/components/teams/TeamBib';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatAmount } from '@/helpers/format';

export type RosterTeam = {
  id: string;
  name: string;
  remainingBudget: number;
  members: { name: string; price: number }[];
};

/** One team's signings, most expensive first. Pass `team={null}` to close. */
export function RosterSheet({
  team,
  rosterSize,
  onClose,
}: {
  team: RosterTeam | null;
  rosterSize: number;
  onClose: () => void;
}) {
  return (
    <Dialog open={team !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>{team && <Roster team={team} rosterSize={rosterSize} />}</DialogContent>
    </Dialog>
  );
}

/** Every squad in one sheet, for the auction console. Tap a team to open its roster. */
export function SquadsSheet({
  teams,
  rosterSize,
  open,
  onOpenChange,
}: {
  teams: RosterTeam[];
  rosterSize: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [teamId, setTeamId] = useState<string | null>(null);
  const team = teams.find((t) => t.id === teamId) ?? null;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setTeamId(null);
        onOpenChange(o);
      }}
    >
      <DialogContent>
        {team ? (
          <>
            <Button variant="ghost" size="sm" className="-mb-2 -ml-3 self-start" onClick={() => setTeamId(null)}>
              <ArrowLeft /> All squads
            </Button>
            <Roster team={team} rosterSize={rosterSize} />
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Squads</DialogTitle>
              <DialogDescription>Tap a team to see who it has signed.</DialogDescription>
            </DialogHeader>
            <ul className="-mx-2 flex flex-col">
              {teams.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => setTeamId(t.id)}
                    className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-2"
                  >
                    <TeamBib id={t.id} name={t.name} />
                    <span className="min-w-0 flex-1 truncate font-semibold">{t.name}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {t.members.length}/{rosterSize}
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Roster({ team, rosterSize }: { team: RosterTeam; rosterSize: number }) {
  const members = [...team.members].sort((a, b) => b.price - a.price);
  const spent = members.reduce((sum, m) => sum + m.price, 0);

  return (
    <>
      <DialogHeader>
        <div className="flex items-center gap-3">
          <TeamBib id={team.id} name={team.name} size="lg" />
          <DialogTitle className="min-w-0 text-2xl break-words">{team.name}</DialogTitle>
        </div>
        <DialogDescription className="sr-only">Players signed and points left.</DialogDescription>
      </DialogHeader>

      <dl className="grid grid-cols-3 gap-3 rounded-lg bg-surface-2 p-4">
        <Stat label="Left" value={formatAmount(team.remainingBudget)} />
        <Stat label="Spent" value={formatAmount(spent)} />
        <Stat label="Players" value={`${members.length}/${rosterSize}`} />
      </dl>

      {members.length === 0 ? (
        <p className="py-6 text-center text-muted-foreground">No players signed yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {members.map((m, i) => (
            <li key={i} className="flex min-h-12 items-center justify-between gap-3 py-2">
              <span className="min-w-0 truncate font-semibold">{m.name}</span>
              <span className="figure shrink-0 text-xl">{formatAmount(m.price)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse gap-1">
      <dt className="text-[0.9375rem] text-muted-foreground">{label}</dt>
      <dd className="figure text-2xl">{value}</dd>
    </div>
  );
}
