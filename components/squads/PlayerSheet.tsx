'use client';

import { useState, type FormEvent } from 'react';
import { useMutation } from 'convex/react';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import { amountProblem } from '@/convex/lib/amounts';
import { otherCaptain, whyNoMoreCaptains } from '@/convex/lib/captains';
import type { Id, PlayerWithImage } from '@/types';
import { PhotoField, type PickedPhoto } from '@/components/squads/PhotoField';
import { useTournament } from '@/components/shell/TournamentContext';
import { AvatarImage } from '@/components/ui/avatar-image';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useConfirm } from '@/components/ui/confirm';
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldError, invalidProps } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { RoleInput } from '@/components/sport/RoleInput';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { attempt } from '@/helpers/errors';
import { formatAmount } from '@/helpers/format';
import { uploadFile } from '@/helpers/upload';
import { useEdits } from '@/helpers/useEdits';

const NO_TEAM = 'none';

const toDeal = ({ teamId, price }: { teamId: string; price: string }) =>
  teamId === NO_TEAM ? null : { teamId: teamId as Id<'teams'>, price: Number(price) };

/** Everything about one player, saved with one button. */
export function PlayerSheet({
  players,
  openId,
  onClose,
}: {
  players: PlayerWithImage[];
  openId: Id<'players'> | null;
  onClose: () => void;
}) {
  const player = players.find((p) => p._id === openId);
  return (
    <FormDialog open={!!player} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {player && <PlayerForm key={player._id} player={player} players={players} onClose={onClose} />}
      </DialogContent>
    </FormDialog>
  );
}

function PlayerForm({
  player,
  players,
  onClose,
}: {
  player: PlayerWithImage;
  players: PlayerWithImage[];
  onClose: () => void;
}) {
  const { teams, tournament } = useTournament();
  const update = useMutation(api.players.update);
  const remove = useMutation(api.players.remove);
  const uploadUrl = useMutation(api.players.generateUploadUrl);
  const confirm = useConfirm();

  const sold = player.status === 'sold';
  const defaultMin = tournament.minBid ?? 100;

  const saved = {
    name: player.name,
    role: player.role ?? '',
    captain: { on: player.isCaptain, min: player.isCaptain ? String(player.captainMinBid ?? '') : '' },
    deal: {
      teamId: ((sold && player.soldToTeamId) || NO_TEAM) as string,
      price: sold ? String(player.soldPrice ?? 0) : '0',
    },
  };
  const { form, set, changed, resolve, send } = useEdits(saved, {
    name: ['Name', (v) => v],
    role: ['Role', (v) => v.trim() || 'none'],
    captain: ['Captain', (v) => (v.on ? `yes, opening at ${formatAmount(Number(v.min || defaultMin))}` : 'no')],
    deal: [
      'Team',
      (v) =>
        v.teamId === NO_TEAM
          ? 'none'
          : `${teams.find((t) => t._id === v.teamId)?.name ?? 'another team'} for ${formatAmount(Number(v.price))}`,
    ],
  });
  const { captain, deal } = form;
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [busy, setBusy] = useState(false);

  const priceProblem =
    deal.teamId === NO_TEAM
      ? null
      : amountProblem('price', deal.price === '' ? NaN : Number(deal.price), player.soldPrice);
  const openingProblem =
    captain.min === '' ? null : amountProblem('openingBid', Number(captain.min), player.captainMinBid);

  const captainProblem = captain.on ? whyNotCaptain() : null;
  function whyNotCaptain() {
    const other = otherCaptain(players, deal.teamId, player._id);
    if (other) {
      return `${teams.find((t) => t._id === deal.teamId)?.name} already have a captain, ${other.name}. Untick them first, or pick another team.`;
    }
    if (player.isCaptain) return null;
    return whyNoMoreCaptains({ captains: players.filter((p) => p.isCaptain).length, teams: teams.length });
  }

  // Amounts whose field is hidden for now. Kept out of the edits, where they would count as a change.
  const [hidden, setHidden] = useState({ price: '0', min: '' });
  function pickTeam(teamId: string) {
    if (teamId === NO_TEAM) setHidden({ ...hidden, price: deal.price });
    const price = deal.teamId === NO_TEAM ? hidden.price : deal.price;
    set({ deal: { teamId, price: teamId === NO_TEAM ? '0' : price } });
  }
  function setCaptain(on: boolean) {
    if (!on) setHidden({ ...hidden, min: captain.min });
    set({ captain: { on, min: on ? hidden.min : '' } });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const sheet = e.currentTarget;
    if (!form.name.trim() || priceProblem || openingProblem || captainProblem) return;
    const edits = await resolve(confirm);
    if (!edits) return;
    const { changed } = edits;
    setBusy(true);
    let ok = await send(changed, () =>
      attempt(
        () =>
          update({
            playerId: player._id,
            name: changed.name?.trim(),
            role: changed.role?.trim(),
            isCaptain: changed.captain?.on,
            // Empty means the tournament's minimum, so an amount saved earlier has to go.
            captainMinBid: changed.captain && (changed.captain.min ? Number(changed.captain.min) : null),
            deal: changed.deal && toDeal(changed.deal),
          }),
        'Could not save the player',
      ),
    );
    // Last, because somebody else may save while it uploads.
    if (ok && photo) {
      try {
        const imageStorageId = (await uploadFile(await uploadUrl(), photo.file)) as Id<'_storage'>;
        await update({ playerId: player._id, imageStorageId });
      } catch {
        ok = false;
        toast.error('The photo didn’t save. Everything else did.');
      }
    }
    setBusy(false);
    // Closed early, there may be another sheet open by now.
    if (ok && sheet.isConnected) onClose();
  }

  async function removePlayer() {
    const ok = await confirm({
      title: `Remove ${player.name}?`,
      body: sold ? 'Their team gets the money back.' : undefined,
      action: 'Remove player',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    const removed = await attempt(() => remove({ playerId: player._id }), 'Could not remove the player');
    setBusy(false);
    if (removed) {
      toast.success(`${player.name} removed`);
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
        <DialogTitle>{player.name}</DialogTitle>
        <DialogDescription>
          {sold
            ? `Sold for ${formatAmount(player.soldPrice)}`
            : player.status === 'unsold'
              ? 'Went unsold'
              : 'In the pool'}
        </DialogDescription>
      </DialogHeader>

      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5">
        <PhotoField
          noun="photo"
          currentUrl={player.imageUrl}
          picked={photo}
          onPick={setPhoto}
          fallback={<AvatarImage name={player.name} className="size-14 text-xl" />}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="edit-player-name">
            <Input
              id="edit-player-name"
              autoComplete="off"
              value={form.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </Field>
          <Field label="Role" htmlFor="edit-player-role">
            <RoleInput
              id="edit-player-role"
              placeholder="Optional"
              value={form.role}
              onChange={(e) => set({ role: e.target.value })}
            />
          </Field>
        </div>

        <div>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
            <Checkbox
              checked={captain.on}
              aria-describedby={captainProblem ? 'edit-captain-problem' : undefined}
              onCheckedChange={(c) => setCaptain(c === true)}
            />
            Captain
          </label>
          {captainProblem && (
            <p id="edit-captain-problem" role="alert" className="text-[0.9375rem] text-destructive">
              {captainProblem}
            </p>
          )}
          {captain.on && (
            <Field
              label="Captain’s minimum bid"
              htmlFor="edit-captain-min"
              error={openingProblem && `${openingProblem}.`}
              hint={`Leave empty to use the usual ${formatAmount(defaultMin)}.`}
              className="mt-2"
            >
              <Input
                id="edit-captain-min"
                type="number"
                step="any"
                placeholder={String(defaultMin)}
                value={captain.min}
                onChange={(e) => set({ captain: { ...captain, min: e.target.value } })}
                {...invalidProps('edit-captain-min', openingProblem)}
              />
            </Field>
          )}
        </div>

        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Field label="Team" htmlFor="edit-player-team">
            <Select value={deal.teamId} onValueChange={pickTeam}>
              <SelectTrigger id="edit-player-team">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_TEAM}>
                  {player.status === 'unsold' ? 'None (unsold)' : 'None (in the pool)'}
                </SelectItem>
                {teams.map((t) => (
                  <SelectItem key={t._id} value={t._id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Price" htmlFor="edit-player-price">
            <Input
              id="edit-player-price"
              type="number"
              step="any"
              disabled={deal.teamId === NO_TEAM}
              value={deal.teamId === NO_TEAM ? '' : deal.price}
              onChange={(e) => set({ deal: { ...deal, price: e.target.value } })}
              {...invalidProps('edit-player-price', priceProblem)}
            />
          </Field>
          {/* The price field is too narrow for a sentence. */}
          {priceProblem && (
            <FieldError id="edit-player-price" className="col-span-2 mt-0">
              {priceProblem}.
            </FieldError>
          )}
          <p className="col-span-2 -mt-1 text-[0.9375rem] text-muted-foreground">
            Pick a team to skip the auction for this player. The price comes off the team’s budget; use 0 for free.
          </p>
        </div>
      </fieldset>

      <Button
        variant="destructive-quiet"
        disabled={busy}
        onClick={() => void removePlayer()}
        className="-ml-4 self-start"
      >
        <Trash2 /> Remove player
      </Button>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary" disabled={busy}>
            Cancel
          </Button>
        </DialogClose>
        <Button
          type="submit"
          disabled={busy || !form.name.trim() || !!priceProblem || !!openingProblem || !!captainProblem}
        >
          {busy ? 'Saving…' : 'Save player'}
        </Button>
      </DialogFooter>
    </form>
  );
}
