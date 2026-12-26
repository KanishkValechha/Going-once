'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation } from 'convex/react';
import { Check, Minus, Plus, Shirt } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import { useTournament } from '@/components/shell/TournamentContext';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { attempt } from '@/helpers/errors';
import { FORMAT_DESC, FORMAT_LABEL, FORMAT_ORDER } from '@/helpers/tournament';
import { cn } from '@/lib/utils';
import type { TournamentFormat } from '@/types';

const pairs = (n: number) => (n * (n - 1)) / 2;

/** How many matches a format makes, not counting byes. */
function countMatches(format: TournamentFormat, teams: number, groups: number, advance: number): number {
  if (format === 'round_robin') return pairs(teams);
  if (format === 'double_round_robin') return pairs(teams) * 2;
  if (format === 'single_elimination') return teams - 1;
  let total = groups * advance - 1;
  for (let g = 0; g < groups; g++) total += pairs(Math.floor(teams / groups) + (g < teams % groups ? 1 : 0));
  return total;
}

/** First visit to Matches: choose how teams play each other, then draw at random. */
export function DrawMatches() {
  const { id, tournament, progress } = useTournament();
  const generate = useMutation(api.bracket.generate);
  const teams = progress.teamCount;
  const canGroup = teams >= 4;

  const preferred = tournament.format ?? 'round_robin';
  const [format, setFormat] = useState<TournamentFormat>(
    preferred === 'groups_knockout' && !canGroup ? 'round_robin' : preferred,
  );
  const [groupChoice, setGroups] = useState(2);
  const [advanceChoice, setAdvance] = useState(2);
  const [busy, setBusy] = useState(false);

  if (teams < 2) {
    return (
      <EmptyState
        icon={Shirt}
        title="Add your teams first"
        body="You need at least two teams before you can draw matches."
        action={
          <Button asChild>
            <Link href={`/admin/${id}/squads`} prefetch>
              Add teams
            </Link>
          </Button>
        }
      />
    );
  }

  const maxGroups = Math.floor(teams / 2);
  const groups = Math.min(groupChoice, maxGroups);
  // Someone in every group has to miss out, or the group stage means nothing.
  const maxAdvance = Math.max(1, Math.floor(teams / groups) - 1);
  const advance = Math.min(advanceChoice, maxAdvance);
  const total = countMatches(format, teams, groups, advance);

  async function draw() {
    setBusy(true);
    const ok = await attempt(
      () =>
        generate({
          tournamentId: id,
          format,
          ...(format === 'groups_knockout' ? { groupCount: groups, advancePerGroup: advance } : {}),
        }),
      'Could not draw the matches. Try again.',
    );
    setBusy(false);
    if (ok) toast.success('Matches drawn');
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <fieldset>
        <legend className="mb-3 text-lg">How will your {teams} teams play?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {FORMAT_ORDER.map((f) => {
            const active = f === format;
            const disabled = f === 'groups_knockout' && !canGroup;
            return (
              <button
                key={f}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => setFormat(f)}
                className={cn(
                  'flex items-start gap-3 rounded-xl border-2 bg-surface p-4 text-left transition-colors disabled:bg-surface-2 disabled:text-muted-foreground',
                  active ? 'border-court bg-court-tint' : 'border-input hover:border-court',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2',
                    active ? 'border-court bg-court text-white' : 'border-input',
                  )}
                >
                  {active && <Check className="size-4" strokeWidth={3} />}
                </span>
                <span>
                  <span className="heading block text-lg">{FORMAT_LABEL[f]}</span>
                  <span className="mt-1 block text-muted-foreground">
                    {disabled ? 'Needs at least four teams.' : FORMAT_DESC[f]}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {format === 'groups_knockout' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Stepper label="Groups" value={groups} min={2} max={maxGroups} onChange={setGroups} />
          <Stepper label="Go through from each" value={advance} min={1} max={maxAdvance} onChange={setAdvance} />
        </div>
      )}

      <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:p-5">
        <p className="flex flex-1 items-center gap-3">
          <span className="figure text-5xl text-court">{total}</span>
          <span>
            <span className="block font-semibold">{total === 1 ? 'match' : 'matches'} to play</span>
            <span className="text-muted-foreground">Who plays who is drawn at random.</span>
          </span>
        </p>
        <Button variant="ball" size="lg" disabled={busy} onClick={() => void draw()}>
          {busy ? 'Drawing…' : 'Draw matches'}
        </Button>
      </div>

      {progress.poolCount > 0 && (
        <p className="text-warning">
          {progress.poolCount} {progress.poolCount === 1 ? 'player is' : 'players are'} still waiting in the auction.
          Once you draw matches, the live screen moves on from the auction.
        </p>
      )}
    </div>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3 pl-4"
    >
      <span className="font-semibold">{label}</span>
      <span className="flex items-center gap-1">
        <Button
          variant="secondary"
          size="icon"
          aria-label="One fewer"
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        >
          <Minus />
        </Button>
        <span aria-live="polite" className="figure w-10 text-center text-2xl">
          {value}
        </span>
        <Button
          variant="secondary"
          size="icon"
          aria-label="One more"
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
        >
          <Plus />
        </Button>
      </span>
    </div>
  );
}
