'use client';

import { useState, type ComponentProps, type FormEvent, type ReactNode } from 'react';
import { useMutation } from 'convex/react';
import { ChevronRight, Gavel, Search } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { amountProblem } from '@/convex/lib/amounts';
import { isSquadFull } from '@/convex/lib/budget';
import { captainOf, whyNoMoreCaptains } from '@/convex/lib/captains';
import type { Id, PlayerWithImage, TeamWithLogo, Tournament } from '@/types';
import { useTournament } from '@/components/shell/TournamentContext';
import { TeamBib } from '@/components/teams/TeamBib';
import { AvatarImage } from '@/components/ui/avatar-image';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, invalidProps } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { attempt } from '@/helpers/errors';
import { formatAmount } from '@/helpers/format';

/** Who the captain goes to: a team, or whoever bids most. */
type Goes = Id<'teams'> | 'auction';

const playsFor = (player: PlayerWithImage, team: TeamWithLogo) =>
  player.status === 'sold' && player.soldToTeamId === team._id;

/** Whether somebody new can become a captain. */
const hasRoom = (players: PlayerWithImage[], teams: TeamWithLogo[]) =>
  !whyNoMoreCaptains({ captains: players.filter((p) => p.isCaptain).length, teams: teams.length });

/** A captain who is still waiting can always be given a team. */
const canPick = (player: PlayerWithImage, room: boolean) => (player.isCaptain ? player.status !== 'sold' : room);

const hasPlace = (player: PlayerWithImage, team: TeamWithLogo, tournament: Tournament) =>
  playsFor(player, team) || !isSquadFull(team, tournament);

/**
 * Choose a captain in three questions: who, which team, how much. Nothing is saved before the last one, so once a
 * player is picked there is something to lose.
 */
export function ChooseCaptain({
  players,
  forTeam,
  onClose,
}: {
  players: PlayerWithImage[];
  /** The team it was opened for, which answers the second question. */
  forTeam: Id<'teams'> | null;
  onClose: () => void;
}) {
  const { teams, tournament } = useTournament();
  const [playerId, setPlayerId] = useState<Id<'players'> | null>(null);
  const [goes, setGoes] = useState<Goes | null>(forTeam);
  const [saved, setSaved] = useState<string | null>(null);
  const player = players.find((p) => p._id === playerId);
  const team = teams.find((t) => t._id === goes);

  function pickPlayer(p: PlayerWithImage) {
    setPlayerId(p._id);
    if (team && !hasPlace(p, team, tournament)) setGoes(null);
  }

  /** Back to the last question they saw, which isn't the team if the window was opened for one. */
  function backFromAmount() {
    if (goes === forTeam) setPlayerId(null);
    else setGoes(null);
  }

  function next() {
    setPlayerId(null);
    setGoes(null);
    setSaved(null);
  }

  if (saved) return <Saved title={saved} players={players} onNext={next} onClose={onClose} />;
  if (!player) return <WhichPlayer players={players} team={team} onPick={pickPlayer} />;
  if (team) return <TeamPrice player={player} team={team} onBack={backFromAmount} onSaved={setSaved} />;
  if (goes === 'auction') return <OpeningBid player={player} onBack={backFromAmount} onSaved={setSaved} />;
  return <WhichTeam player={player} players={players} onPick={setGoes} onBack={() => setPlayerId(null)} />;
}

function WhichPlayer({
  players,
  team,
  onPick,
}: {
  players: PlayerWithImage[];
  team?: TeamWithLogo;
  onPick: (player: PlayerWithImage) => void;
}) {
  const { teams } = useTournament();
  const [search, setSearch] = useState('');
  const needle = search.trim().toLowerCase();
  const room = hasRoom(players, teams);
  // The rest stay in the list, greyed out, so a search for one of them says why.
  const matching = players
    .filter((p) => p.name.toLowerCase().includes(needle))
    .sort((a, b) => Number(canPick(b, room)) - Number(canPick(a, room)));

  function note(p: PlayerWithImage) {
    if (p.isCaptain && p.status !== 'sold') return 'Captain, waiting for the auction';
    const theirTeam = p.status === 'sold' && teams.find((t) => t._id === p.soldToTeamId);
    if (!theirTeam) return p.isCaptain ? 'Already a captain' : p.role;
    return p.isCaptain ? `Captain of ${theirTeam.name}` : theirTeam.name;
  }

  return (
    <>
      <StepHeader title={team ? `Who leads ${team.name}?` : 'Who is the captain?'}>
        {room ? (
          <CaptainCount players={players} />
        ) : (
          'There is already a captain for every team. You can give a waiting one a team now. To choose someone else, close this, tap a captain and untick Captain.'
        )}
      </StepHeader>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          aria-label="Search players"
          placeholder="Search players"
          className="pl-10"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <Choices>
        {matching.map((p) => (
          <Choice
            key={p._id}
            icon={<AvatarImage src={p.imageUrl} name={p.name} />}
            title={p.name}
            note={note(p)}
            disabled={!canPick(p, room)}
            onClick={() => onPick(p)}
          />
        ))}
        {matching.length === 0 && <li className="py-6 text-center text-muted-foreground">Nobody matches.</li>}
      </Choices>
    </>
  );
}

function WhichTeam({
  player,
  players,
  onPick,
  onBack,
}: {
  player: PlayerWithImage;
  players: PlayerWithImage[];
  onPick: (goes: Goes) => void;
  onBack: () => void;
}) {
  const { teams, tournament } = useTournament();

  function note(team: TeamWithLogo) {
    if (!hasPlace(player, team, tournament)) return 'Squad full, so choose one of their own players';
    const left = `${formatAmount(team.remainingBudget)} left`;
    return playsFor(player, team) ? `Already in this team, ${left}` : left;
  }

  return (
    <>
      <StepHeader title={`Which team for ${player.name}?`}>These teams still need a captain.</StepHeader>
      <Choices>
        {teams
          .filter((t) => !captainOf(players, t._id))
          .map((t) => (
            <Choice
              key={t._id}
              icon={<TeamBib id={t._id} name={t.name} />}
              title={t.name}
              note={note(t)}
              disabled={!hasPlace(player, t, tournament)}
              onClick={() => onPick(t._id)}
            />
          ))}
        <Choice
          icon={
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-court-tint text-court">
              <Gavel className="size-5" aria-hidden />
            </span>
          }
          title="Let teams bid for them"
          note="They come up in the auction"
          onClick={() => onPick('auction')}
        />
      </Choices>
      <DialogFooter data-unsaved>
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
      </DialogFooter>
    </>
  );
}

/** What a player's old team gets back when they leave it. */
function refundNote(player: PlayerWithImage, teams: TeamWithLogo[]) {
  const oldTeam = player.status === 'sold' && teams.find((t) => t._id === player.soldToTeamId);
  return oldTeam ? ` ${oldTeam.name} get their ${formatAmount(player.soldPrice)} back.` : '';
}

type AmountStep = { player: PlayerWithImage; onBack: () => void; onSaved: (title: string) => void };

function TeamPrice({ player, team, onBack, onSaved }: AmountStep & { team: TeamWithLogo }) {
  const { teams } = useTournament();
  const update = useMutation(api.players.update);
  const stays = playsFor(player, team);
  const paid = stays ? (player.soldPrice ?? 0) : 0;
  const most = team.remainingBudget + paid;

  return (
    <AmountForm
      title={`How much do ${team.name} pay?`}
      description={`${player.name} becomes their captain.${stays ? '' : refundNote(player, teams)}`}
      label="Price"
      hint={`${team.name} have ${formatAmount(most)} to spend. Use 0 for free.`}
      suggested={String(stays ? paid : (player.captainMinBid ?? 0))}
      problem={(price) => {
        if (price === '') return 'Enter a price, or 0 for free.';
        if (Number(price) > most) return `That is more than ${team.name} have.`;
        const wrong = amountProblem('price', Number(price), player.soldPrice);
        return wrong && `${wrong}.`;
      }}
      onBack={onBack}
      onSave={async (price) => {
        const deal = { teamId: team._id, price: Number(price) };
        const save = () => update({ playerId: player._id, isCaptain: true, deal });
        if (await attempt(save, `Could not make ${player.name} captain`)) onSaved(`${player.name} leads ${team.name}`);
      }}
    />
  );
}

function OpeningBid({ player, onBack, onSaved }: AmountStep) {
  const { teams, tournament } = useTournament();
  const update = useMutation(api.players.update);
  const usual = tournament.minBid ?? 100;

  return (
    <AmountForm
      title="Where does the bidding open?"
      description={`Any team without a captain can bid for ${player.name}.${refundNote(player, teams)}`}
      label="Opening bid"
      hint={`Leave empty to use the usual ${formatAmount(usual)}.`}
      suggested={String(player.captainMinBid ?? '')}
      placeholder={String(usual)}
      problem={(bid) => {
        const wrong = bid === '' ? null : amountProblem('openingBid', Number(bid), player.captainMinBid);
        return wrong && `${wrong}.`;
      }}
      onBack={onBack}
      onSave={async (bid) => {
        const captainMinBid = bid === '' ? null : Number(bid);
        const save = () => update({ playerId: player._id, isCaptain: true, captainMinBid, deal: null });
        if (await attempt(save, `Could not make ${player.name} captain`)) onSaved(`${player.name} goes to the auction`);
      }}
    />
  );
}

function AmountForm({
  title,
  description,
  label,
  hint,
  suggested,
  placeholder,
  problem,
  onBack,
  onSave,
}: {
  title: string;
  description: string;
  label: string;
  hint: string;
  /** Shown until something is typed. */
  suggested: string;
  placeholder?: string;
  /** What is wrong with an amount, if anything. */
  problem: (amount: string) => string | null;
  onBack: () => void;
  onSave: (amount: string) => Promise<void>;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const amount = typed ?? suggested;
  const error = problem(amount);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (error) return;
    setBusy(true);
    await onSave(amount);
    setBusy(false);
  }

  return (
    <form onSubmit={(e) => void submit(e)} data-unsaved={!busy} className="flex flex-col gap-5">
      <StepHeader title={title}>{description}</StepHeader>
      <Field label={label} htmlFor="captain-amount" error={error} hint={hint}>
        <Input
          id="captain-amount"
          type="number"
          step="any"
          disabled={busy}
          placeholder={placeholder}
          value={amount}
          onChange={(e) => setTyped(e.target.value)}
          {...invalidProps('captain-amount', error)}
        />
      </Field>
      <DialogFooter>
        <Button variant="secondary" onClick={onBack} disabled={busy}>
          Back
        </Button>
        <Button type="submit" disabled={busy || !!error}>
          {busy ? 'Saving…' : 'Make captain'}
        </Button>
      </DialogFooter>
    </form>
  );
}

function Saved({
  title,
  players,
  onNext,
  onClose,
}: {
  title: string;
  players: PlayerWithImage[];
  onNext: () => void;
  onClose: () => void;
}) {
  const { teams } = useTournament();
  const room = hasRoom(players, teams);
  const more = teams.some((t) => !captainOf(players, t._id)) && players.some((p) => canPick(p, room));

  return (
    <>
      <StepHeader title={title}>
        <CaptainCount players={players} />
      </StepHeader>
      <DialogFooter>
        <Button variant={more && room ? 'secondary' : 'default'} onClick={onClose}>
          Done
        </Button>
        {more && (
          <Button variant={room ? 'default' : 'secondary'} onClick={onNext}>
            Next captain
          </Button>
        )}
      </DialogFooter>
    </>
  );
}

/** How far along they are, such as "2 of 4 teams have a captain. 1 is waiting for the auction." */
function CaptainCount({ players }: { players: PlayerWithImage[] }) {
  const { teams } = useTournament();
  const leading = teams.filter((t) => captainOf(players, t._id)).length;
  const waiting = players.filter((p) => p.isCaptain && p.status !== 'sold').length;
  return (
    <>
      {leading} of {teams.length} teams have a captain.
      {waiting > 0 && ` ${waiting} ${waiting === 1 ? 'is' : 'are'} waiting for the auction.`}
    </>
  );
}

const focus = (title: HTMLElement | null) => title?.focus();

/** The question. It takes focus, so a screen reader reads each new step and a phone's keyboard stays down. */
function StepHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <DialogHeader>
      <DialogTitle ref={focus} tabIndex={-1} className="wrap-break-word outline-none">
        {title}
      </DialogTitle>
      <DialogDescription className="wrap-break-word">{children}</DialogDescription>
    </DialogHeader>
  );
}

function Choices({ children }: { children: ReactNode }) {
  return <ul className="-my-2 divide-y divide-border sm:max-h-[45vh] sm:overflow-y-auto">{children}</ul>;
}

function Choice({
  icon,
  title,
  note,
  ...props
}: { icon: ReactNode; title: string; note?: string } & ComponentProps<'button'>) {
  return (
    <li>
      <button
        type="button"
        className="flex min-h-14 w-full items-center gap-3 rounded-lg px-1 py-2 text-left -outline-offset-3 transition-colors enabled:hover:bg-court-tint disabled:text-muted-foreground"
        {...props}
      >
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{title}</span>
          {note && <span className="block text-[0.9375rem] wrap-break-word text-muted-foreground">{note}</span>}
        </span>
        {!props.disabled && <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />}
      </button>
    </li>
  );
}
