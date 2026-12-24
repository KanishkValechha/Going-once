'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from 'convex/react';
import { ChevronDown, Plus } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import type { TournamentFormat } from '@/types';
import { RulesFields, draftOf, readDraft } from '@/components/sport/RulesFields';
import { SportPicker } from '@/components/sport/SportPicker';
import { FinishOneFirst } from '@/components/tournaments/FinishOneFirst';
import { FormatPicker } from '@/components/tournaments/FormatPicker';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { SPORTS, describeRules, rulesProblem, type Sport } from '@/convex/lib/sports';
import { attempt } from '@/helpers/errors';
import { formatAmount } from '@/helpers/format';

/** "New tournament" button and the form behind it. */
export function CreateTournament() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ball" size="lg">
          <Plus /> New tournament
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <CreateSteps onCancel={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** The form, or a way to make room first when every place on air is taken. */
function CreateSteps({ onCancel }: { onCancel: () => void }) {
  const places = useQuery(api.tournaments.onAir);
  // Once the form is open it stays, so nobody loses what they typed if the last
  // place goes meanwhile. The server checks again when they submit.
  const [hasRoom, setHasRoom] = useState(false);
  if (places && !places.full && !hasRoom) setHasRoom(true);

  if (hasRoom) return <CreateForm onCancel={onCancel} />;
  return (
    <>
      <DialogHeader>
        <DialogTitle>New tournament</DialogTitle>
        <DialogDescription className={places ? 'sr-only' : undefined}>
          {places ? 'Finish a tournament to make room for a new one.' : 'One moment.'}
        </DialogDescription>
      </DialogHeader>
      {places ? <FinishOneFirst places={places} /> : <Spinner label="Checking what is on air" />}
    </>
  );
}

function CreateForm({ onCancel }: { onCancel: () => void }) {
  const create = useMutation(api.tournaments.create);
  const router = useRouter();
  const [name, setName] = useState('');
  const [sport, setSport] = useState<Sport | null>(null);
  const [rules, setRules] = useState(() => draftOf(SPORTS.other.rules));
  const [format, setFormat] = useState<TournamentFormat>('round_robin');
  const [purse, setPurse] = useState('10000');
  const [squad, setSquad] = useState('11');
  const [step, setStep] = useState('100');
  const [busy, setBusy] = useState(false);

  const matchRules = readDraft(rules);
  const problem = rulesProblem(matchRules);

  /** Picking a sport fills in its usual rules and squad size. */
  function pickSport(next: Sport) {
    setSport(next);
    setRules(draftOf(SPORTS[next].rules));
    setSquad(String(SPORTS[next].squad));
  }

  const amounts = { purse: Number(purse), squad: Number(squad), step: Number(step) };
  const valid = amounts.purse > 0 && Number.isInteger(amounts.squad) && amounts.squad > 0 && amounts.step > 0;
  // New tournaments open every lot at 100, so a purse has to cover a full squad at that price.
  const tooSmall = valid && amounts.purse < amounts.squad * 100;

  const ready = !!name.trim() && !!sport && !problem && valid && !tooSmall;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    const ok = await attempt(async () => {
      const id = await create({
        name: name.trim(),
        sport,
        rules: matchRules,
        format,
        defaultBudget: amounts.purse,
        rosterSize: amounts.squad,
        minBidIncrement: amounts.step,
      });
      router.push(`/admin/${id}`);
    }, 'Could not create the tournament');
    if (!ok) setBusy(false);
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>New tournament</DialogTitle>
        <DialogDescription>You can change all of this later in Settings.</DialogDescription>
      </DialogHeader>
      <Field label="Name" htmlFor="new-name">
        <Input
          id="new-name"
          autoFocus
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Riverside Premier League"
        />
      </Field>
      <SportPicker legend="What are you playing?" value={sport} onChange={pickSport} />
      {/* Football and the like have nothing to set, so there is nothing to open. */}
      {sport && (sport === 'other' || matchRules.kind !== 'points') && (
        <Preset key={sport} title="Match rules" summary={problem ?? describeRules(matchRules)}>
          <RulesFields sport={sport} value={rules} onChange={setRules} />
          {problem && <p className="mt-3 text-[0.9375rem] text-destructive">{problem}.</p>}
        </Preset>
      )}
      <FormatPicker value={format} onChange={setFormat} />
      <Preset
        title="Auction settings"
        summary={
          valid ? `Teams spend ${formatAmount(amounts.purse)} on ${amounts.squad} players` : 'Check the numbers below'
        }
      >
        <div className="grid grid-cols-3 gap-3">
          <Field label="Purse" htmlFor="new-purse">
            <Input id="new-purse" type="number" min={1} value={purse} onChange={(e) => setPurse(e.target.value)} />
          </Field>
          <Field label="Squad size" htmlFor="new-squad">
            <Input id="new-squad" type="number" min={1} value={squad} onChange={(e) => setSquad(e.target.value)} />
          </Field>
          <Field label="Bid step" htmlFor="new-step">
            <Input id="new-step" type="number" min={1} value={step} onChange={(e) => setStep(e.target.value)} />
          </Field>
          <p className={`col-span-3 text-[0.9375rem] ${tooSmall ? 'text-destructive' : 'text-muted-foreground'}`}>
            {tooSmall
              ? `A squad of ${amounts.squad} costs at least ${formatAmount(amounts.squad * 100)} at the minimum bid of 100. Raise the purse or shrink the squad.`
              : 'Purse is what each team can spend. Bid step is the least a bid goes up by.'}
          </p>
        </div>
      </Preset>
      <DialogFooter>
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || !ready}>
          {busy ? 'Creating…' : 'Create tournament'}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Settings that already have a sensible answer: a one-line summary that opens to change it. */
function Preset({ title, summary, children }: { title: string; summary: string; children: ReactNode }) {
  return (
    // It can open at the foot of the sheet, so bring the fields out from behind the buttons.
    <details
      className="group rounded-lg border border-border"
      onToggle={(e) => e.currentTarget.open && e.currentTarget.scrollIntoView({ block: 'center' })}
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-3 py-2 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block font-semibold">{title}</span>
          <span className="block text-[0.9375rem] text-muted-foreground">{summary}</span>
        </span>
        <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-border p-3">{children}</div>
    </details>
  );
}
