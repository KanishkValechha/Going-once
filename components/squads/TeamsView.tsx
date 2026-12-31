'use client';

import { useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useMutation } from 'convex/react';
import { ChevronRight, Plus, Shirt, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import type { Id, PlayerWithImage, TeamWithLogo } from '@/types';
import { PhotoField, type PickedPhoto } from '@/components/squads/PhotoField';
import { useTournament, useTournamentQuery } from '@/components/shell/TournamentContext';
import { TeamBib } from '@/components/teams/TeamBib';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, invalidProps } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { amountProblem } from '@/convex/lib/amounts';
import { whyCaptainsNeedTeam } from '@/convex/lib/captains';
import { whyTeamStays } from '@/convex/lib/teams';
import { attempt } from '@/helpers/errors';
import { formatAmount } from '@/helpers/format';
import { uploadFile } from '@/helpers/upload';
import { useEdits } from '@/helpers/useEdits';

export function TeamsView({ players }: { players: PlayerWithImage[] }) {
  const { teams, tournament } = useTournament();
  const [openId, setOpenId] = useState<Id<'teams'> | null>(null);
  const open = teams.find((t) => t._id === openId) ?? null;

  // Team purses can differ, so spend comes from what the players cost.
  const squads = useMemo(() => {
    const map = new Map<string, PlayerWithImage[]>();
    for (const p of players) {
      if (p.status !== 'sold' || !p.soldToTeamId) continue;
      map.set(p.soldToTeamId, [...(map.get(p.soldToTeamId) ?? []), p]);
    }
    return map;
  }, [players]);
  const spent = (teamId: string) => (squads.get(teamId) ?? []).reduce((sum, p) => sum + (p.soldPrice ?? 0), 0);

  return (
    <div className="flex flex-col gap-5">
      <AddTeam />
      {teams.length === 0 ? (
        <EmptyState
          icon={Shirt}
          title="No teams yet"
          body="Type a name above and press Add. Don’t know the teams yet? Start with the players."
          action={
            <Button variant="secondary" asChild>
              <Link href="?view=players" replace scroll={false} prefetch>
                Go to players
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="ruled">
          {teams.map((t) => (
            <button
              key={t._id}
              type="button"
              onClick={() => setOpenId(t._id)}
              className="flex w-full items-center gap-3 ruled-row min-h-18 py-3 text-left transition-colors -outline-offset-3 hover:bg-court-tint sm:gap-4"
            >
              <TeamBib id={t._id} name={t.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-lg leading-snug font-semibold">{t.name}</span>
                <span className="block text-muted-foreground">
                  {t.playersWon} of {tournament.rosterSize} players
                </span>
              </span>
              <span className="text-right">
                <span className="block">
                  <span className="figure text-xl">{formatAmount(t.remainingBudget)}</span> left
                </span>
                <span className="block text-[0.9375rem] text-muted-foreground tabular-nums">
                  {spent(t._id) > 0 ? `${formatAmount(spent(t._id))} spent` : 'to spend'}
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          ))}
        </div>
      )}
      <FormDialog open={open !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent>
          {open && (
            <TeamSheet
              key={open._id}
              team={open}
              squad={squads.get(open._id) ?? []}
              captains={players.filter((p) => p.isCaptain).length}
              onClose={() => setOpenId(null)}
            />
          )}
        </DialogContent>
      </FormDialog>
    </div>
  );
}

function AddTeam() {
  const { id, teams } = useTournament();
  const create = useMutation(api.teams.create);
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const trimmed = name.trim();
  const duplicate = teams.some((t) => t.name.toLowerCase() === trimmed.toLowerCase());

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!trimmed || duplicate) return;
    // Clear straight away so the next name can be typed while this one saves.
    setName('');
    input.current?.focus();
    if (!(await attempt(() => create({ tournamentId: id, name: trimmed }), `Could not add ${trimmed}`))) {
      setName((current) => current || trimmed);
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)}>
      <Field
        label="Add a team"
        htmlFor="team-name"
        hint={
          duplicate && trimmed ? (
            <span className="text-destructive">You already have a team called {trimmed}.</span>
          ) : undefined
        }
      >
        <div className="flex gap-2">
          <Input
            ref={input}
            id="team-name"
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="done"
            placeholder="Team name"
            aria-invalid={duplicate && !!trimmed}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {/* Keep the keyboard up when the button is tapped. */}
          <Button type="submit" disabled={!trimmed || duplicate} onMouseDown={(e) => e.preventDefault()}>
            <Plus /> Add
          </Button>
        </div>
      </Field>
    </form>
  );
}

function TeamSheet({
  team,
  squad,
  captains,
  onClose,
}: {
  team: TeamWithLogo;
  squad: PlayerWithImage[];
  /** How many the whole tournament has. */
  captains: number;
  onClose: () => void;
}) {
  const update = useMutation(api.teams.update);
  const remove = useMutation(api.teams.remove);
  const uploadUrl = useMutation(api.teams.generateUploadUrl);
  const confirm = useConfirm();
  const { teams, tournament } = useTournament();
  const stays =
    whyTeamStays(team, useTournamentQuery(api.bracket.view)?.matches ?? []) ??
    whyCaptainsNeedTeam(team.name, { captains, teams: teams.length });
  const saved = { name: team.name, budget: String(team.remainingBudget) };
  const { form, set, changed, resolve, send } = useEdits(saved, {
    name: ['Team name', (v) => v],
    budget: ['Left to spend', (v) => formatAmount(Number(v))],
  });
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [busy, setBusy] = useState(false);

  const budgetProblem = amountProblem('budget', form.budget === '' ? NaN : Number(form.budget), team.remainingBudget);
  const roster = [...squad].sort(
    (a, b) => Number(b.isCaptain) - Number(a.isCaptain) || (b.soldPrice ?? 0) - (a.soldPrice ?? 0),
  );

  async function save(e: FormEvent) {
    e.preventDefault();
    const sheet = e.currentTarget;
    if (!form.name.trim() || budgetProblem) return;
    const edits = await resolve(confirm);
    if (!edits) return;
    const { changed } = edits;
    setBusy(true);
    let ok = await send(changed, () =>
      attempt(
        () =>
          update({
            teamId: team._id,
            name: changed.name?.trim(),
            remainingBudget: changed.budget !== undefined ? Number(changed.budget) : undefined,
          }),
        'Could not save the team',
      ),
    );
    // Last, because somebody else may save while it uploads.
    if (ok && photo) {
      try {
        const logoStorageId = (await uploadFile(await uploadUrl(), photo.file)) as Id<'_storage'>;
        await update({ teamId: team._id, logoStorageId });
      } catch {
        ok = false;
        toast.error('The logo didn’t save. Everything else did.');
      }
    }
    setBusy(false);
    // Closed early, there may be another sheet open by now.
    if (ok && sheet.isConnected) onClose();
  }

  async function removeTeam() {
    const ok = await confirm({
      title: `Remove ${team.name}?`,
      body: squad.length
        ? `Its ${squad.length === 1 ? 'player goes' : `${squad.length} players go`} back to the pool.`
        : undefined,
      action: 'Remove team',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    const removed = await attempt(() => remove({ teamId: team._id }), 'Could not remove the team');
    setBusy(false);
    if (removed) {
      toast.success(`${team.name} removed`);
      onClose();
    }
  }

  return (
    <form
      onSubmit={(e) => void save(e)}
      data-unsaved={!busy && (Object.keys(changed).length > 0 || photo !== null)}
      className="flex flex-col gap-5"
    >
      <DialogHeader>
        <DialogTitle>{team.name}</DialogTitle>
        <DialogDescription>
          {team.playersWon} of {tournament.rosterSize} players, {formatAmount(team.remainingBudget)} left to spend
        </DialogDescription>
      </DialogHeader>

      {roster.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {roster.map((p) => (
            <li key={p._id} className="flex items-baseline justify-between gap-3 px-3 py-2">
              <span className="min-w-0 truncate">
                <span className="font-semibold">{p.name}</span>
                {p.isCaptain && <span className="text-muted-foreground"> (captain)</span>}
              </span>
              <span className="figure text-lg">{formatAmount(p.soldPrice)}</span>
            </li>
          ))}
        </ul>
      )}

      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5">
        <PhotoField
          noun="logo"
          currentUrl={team.logoUrl}
          picked={photo}
          onPick={setPhoto}
          fallback={<TeamBib id={team._id} name={team.name} size="lg" />}
        />
        <Field label="Team name" htmlFor="edit-team-name">
          <Input
            id="edit-team-name"
            autoComplete="off"
            value={form.name}
            onChange={(e) => set({ name: e.target.value })}
          />
        </Field>
        <Field
          label="Left to spend"
          htmlFor="edit-team-budget"
          error={budgetProblem && `${budgetProblem}.`}
          hint="Change this to give one team a bigger or smaller purse than the rest."
        >
          <Input
            id="edit-team-budget"
            type="number"
            step="any"
            value={form.budget}
            onChange={(e) => set({ budget: e.target.value })}
            {...invalidProps('edit-team-budget', budgetProblem)}
          />
        </Field>
      </fieldset>
      {stays ? (
        <p className="text-muted-foreground">{stays}.</p>
      ) : (
        <Button
          variant="destructive-quiet"
          disabled={busy}
          onClick={() => void removeTeam()}
          className="-ml-4 self-start"
        >
          <Trash2 /> Remove team
        </Button>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary" disabled={busy}>
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={busy || !form.name.trim() || !!budgetProblem}>
          {busy ? 'Saving…' : 'Save team'}
        </Button>
      </DialogFooter>
    </form>
  );
}
