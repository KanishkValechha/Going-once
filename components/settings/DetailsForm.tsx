'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useMutation } from 'convex/react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import { useTournament, useTournamentQuery } from '@/components/shell/TournamentContext';
import { RulesFields, draftOf, readDraft, type RulesDraft } from '@/components/sport/RulesFields';
import { SportPicker } from '@/components/sport/SportPicker';
import { FormatPicker } from '@/components/tournaments/FormatPicker';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Preset } from '@/components/ui/preset';
import { amountProblem } from '@/convex/lib/amounts';
import { SPORTS, describeRules, rulesOf, rulesProblem, type Sport } from '@/convex/lib/sports';
import { attempt } from '@/helpers/errors';
import { formatAmount } from '@/helpers/format';
import { knockoutChangeLine } from '@/helpers/matches';
import { FORMAT_LABEL } from '@/helpers/tournament';
import { useEdits } from '@/helpers/useEdits';
import { cn } from '@/lib/utils';

const toNumber = (s: string | undefined) => (s === undefined ? undefined : Number(s));
const showAmount = (s: string) => formatAmount(Number(s));

type AuctionForm = { purse: string; squad: string; minBid: string; step: string };

const AUCTION_FIELDS = [
  { key: 'purse', id: 'set-purse' },
  { key: 'squad', id: 'set-squad' },
  { key: 'minBid', id: 'set-min' },
  { key: 'step', id: 'set-step' },
] as const;

/** The first auction number that is wrong, and its field. */
function auctionProblem(form: AuctionForm, saved: AuctionForm) {
  for (const { key, id } of AUCTION_FIELDS) {
    const text = amountProblem(key, Number(form[key]), Number(saved[key]));
    if (text) return { id, text };
  }
  return null;
}

/** What is wrong with the values as typed, if anything. */
function check(
  form: AuctionForm & { name: string; game: { rules: RulesDraft }; winPoints: string },
  saved: AuctionForm,
) {
  const winPoints = Number(form.winPoints);
  const rulesError = rulesProblem(readDraft(form.game.rules));
  const winError =
    Number.isInteger(winPoints) && winPoints >= 1 && winPoints <= 10
      ? null
      : 'Points for a win must be a whole number from 1 to 10';
  const auctionError = auctionProblem(form, saved);
  const cheapestSquad = Number(form.squad) * Number(form.minBid);
  const tooSmall = !auctionError && Number(form.purse) < cheapestSquad;
  /** The first thing stopping a save, and the field that fixes it. The rules have no fixed field. */
  const blocker: { text: string; id?: string } | null = !form.name.trim()
    ? { id: 'set-name', text: 'The tournament needs a name' }
    : rulesError
      ? { text: rulesError }
      : winError
        ? { id: 'set-win', text: winError }
        : (auctionError ?? (tooSmall ? { id: 'set-purse', text: 'The purse is too small for the squad' } : null));
  return { rulesError, winError, auctionError, cheapestSquad, tooSmall, blocker };
}

/** Name, format and the auction numbers, saved together. */
export function DetailsForm() {
  const { id, tournament } = useTournament();
  const matches = useTournamentQuery(api.bracket.view);
  const update = useMutation(api.tournaments.update);
  const confirm = useConfirm();
  const saved = {
    name: tournament.name,
    // Rules only make sense for their sport, so the two change together.
    game: { sport: tournament.sport ?? null, rules: draftOf(rulesOf(tournament).rules) },
    format: tournament.format ?? ('round_robin' as const),
    purse: String(tournament.defaultBudget),
    squad: String(tournament.rosterSize),
    step: String(tournament.minBidIncrement),
    minBid: String(tournament.minBid ?? 100),
    winPoints: String(rulesOf(tournament).winPoints),
  };
  const [busy, setBusy] = useState(false);
  const { form, set, changed, resolve, send } = useEdits(saved, {
    name: ['Tournament name', (v) => v],
    game: ['Sport', (v) => `${SPORTS[v.sport ?? 'other'].label} (${describeRules(readDraft(v.rules))})`],
    winPoints: ['Points for a win', (v) => v],
    format: ['Format', (v) => FORMAT_LABEL[v]],
    purse: ['Purse per team', showAmount],
    squad: ['Squad size', (v) => v],
    minBid: ['Minimum bid', showAmount],
    step: ['Bid step', showAmount],
  });
  const { sport, rules } = form.game;

  function pickSport(next: Sport) {
    // Coming back to the saved sport brings its saved rules back too.
    const back = next === tournament.sport;
    set({
      game: back ? saved.game : { sport: next, rules: draftOf(SPORTS[next].rules) },
      winPoints: back ? saved.winPoints : String(SPORTS[next].winPoints),
    });
  }
  function setRules(next: RulesDraft) {
    // Fields hidden for these rules still hold text, which isn't a change to save.
    const isSaved =
      sport === saved.game.sport && JSON.stringify(readDraft(next)) === JSON.stringify(readDraft(saved.game.rules));
    set({ game: isSaved ? saved.game : { sport, rules: next } });
  }
  const type =
    (key: 'name' | 'purse' | 'squad' | 'step' | 'minBid' | 'winPoints') => (e: { target: { value: string } }) =>
      set({ [key]: e.target.value });

  const { rulesError, winError, auctionError, cheapestSquad, tooSmall, blocker } = check(form, saved);
  const dirty = Object.keys(changed).length > 0;
  const rulesRef = useRef<HTMLDivElement>(null);

  /** Puts the cursor in the field that needs changing, opening its section first. */
  function showBlocker() {
    const field = blocker?.id
      ? document.getElementById(blocker.id)
      : [...(rulesRef.current?.querySelectorAll('input') ?? [])].find((i) => !i.value || !i.checkValidity());
    if (!field) return;
    const section = field.closest('details');
    if (section) section.open = true;
    field.focus({ preventScroll: true });
    field.scrollIntoView({ block: 'center' });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (blocker) return showBlocker();
    const edits = await resolve(confirm);
    // Somebody else's change can make these values impossible. The bar then says why.
    if (!edits || check(edits.form, edits.saved).blocker) return;
    const sent = edits.changed;
    setBusy(true);
    let change: Awaited<ReturnType<typeof update>> = null;
    const ok = await send(sent, () =>
      attempt(async () => {
        change = await update({
          tournamentId: id,
          name: sent.name?.trim(),
          // Rules never go without their sport, or they could end up on somebody else's pick.
          sport: sent.game && (sent.game.sport ?? 'other'),
          rules: sent.game && readDraft(sent.game.rules),
          // A new sport brings its own points for a win, so say which ones to use.
          winPoints: toNumber(sent.game ? edits.form.winPoints : sent.winPoints),
          format: sent.format,
          defaultBudget: toNumber(sent.purse),
          rosterSize: toNumber(sent.squad),
          minBidIncrement: toNumber(sent.step),
          minBid: toNumber(sent.minBid),
        });
      }, 'Could not save the settings'),
    );
    setBusy(false);
    if (!ok) return;
    toast.success(
      'Settings saved',
      change && matches ? { description: knockoutChangeLine(change, matches), duration: 8000 } : undefined,
    );
  }

  return (
    <form noValidate onSubmit={(e) => void save(e)} className="flex flex-col gap-6">
      <Field label="Tournament name" htmlFor="set-name">
        <Input id="set-name" autoComplete="off" value={form.name} onChange={type('name')} />
      </Field>
      <div className="flex flex-col gap-4">
        <SportPicker value={sport} onChange={pickSport} />
        <div ref={rulesRef}>
          <RulesFields sport={sport ?? 'other'} value={rules} onChange={setRules} />
        </div>
        <Field
          label="Points for a win"
          htmlFor="set-win"
          hint={rules.kind === 'sets' ? undefined : 'A draw is worth 1.'}
          className="max-w-44"
        >
          <Input id="set-win" type="number" min={1} max={10} value={form.winPoints} onChange={type('winPoints')} />
        </Field>
        {(rulesError ?? winError) && <p className="text-destructive">{rulesError ?? winError}.</p>}
        {rules.kind !== 'points' && (
          <p className="text-[0.9375rem] text-muted-foreground">
            You can change {rules.kind === 'sets' ? 'the sets' : 'the overs'} at any time, say for a longer final.
            Matches already played keep their score.
          </p>
        )}
      </div>
      <div>
        <FormatPicker value={form.format} onChange={(format) => set({ format })} />
        <p className="mt-2 text-[0.9375rem] text-muted-foreground">
          Used the next time you draw the matches. A draw you already have stays as it is.
        </p>
      </div>
      <Preset
        title="Auction settings"
        summary={
          !auctionError
            ? `Teams spend ${formatAmount(Number(form.purse))} on ${form.squad} players. Bids open at ${formatAmount(Number(form.minBid))} and go up by ${formatAmount(Number(form.step))}.`
            : 'Check the numbers below'
        }
      >
        <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2">
          <Field
            label="Purse per team"
            htmlFor="set-purse"
            hint="Raising or lowering it moves every team’s remaining budget by the same amount."
          >
            <Input id="set-purse" type="number" min={1} value={form.purse} onChange={type('purse')} />
          </Field>
          <Field
            label="Squad size"
            htmlFor="set-squad"
            hint="The most players a team can have. A full team can’t bid any more."
          >
            <Input id="set-squad" type="number" min={1} value={form.squad} onChange={type('squad')} />
          </Field>
          <Field label="Minimum bid" htmlFor="set-min" hint="Where bidding opens, unless a captain has their own.">
            <Input id="set-min" type="number" min={1} value={form.minBid} onChange={type('minBid')} />
          </Field>
          <Field label="Bid step" htmlFor="set-step" hint="The least a bid goes up by. Steps grow as the price climbs.">
            <Input id="set-step" type="number" min={1} value={form.step} onChange={type('step')} />
          </Field>
        </div>
      </Preset>
      {auctionError ? (
        <p className="text-destructive">{auctionError.text}.</p>
      ) : (
        tooSmall && (
          <p className="text-destructive">
            A squad of {form.squad} costs at least {formatAmount(cheapestSquad)} at that minimum bid. Raise the purse,
            or lower the squad size or minimum bid.
          </p>
        )
      )}
      {/* Follows the page once something changes, so saving is never a scroll away. */}
      <div
        className={cn(
          'flex items-center gap-4',
          dirty &&
            'sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 border-t border-border bg-background px-4 py-3 sm:-mx-6 sm:px-6 md:bottom-0 lg:mx-0 lg:px-0',
        )}
      >
        {dirty && (
          <p
            aria-live="polite"
            className={cn('min-w-0 flex-1 leading-tight font-semibold', blocker && 'text-destructive')}
          >
            {blocker?.text ?? 'Not saved yet'}
          </p>
        )}
        {dirty && blocker ? (
          <Button variant="secondary" size="lg" onClick={showBlocker}>
            Fix it
          </Button>
        ) : (
          <Button type="submit" size={dirty ? 'lg' : 'default'} disabled={busy || !dirty}>
            {busy ? 'Saving…' : 'Save settings'}
          </Button>
        )}
      </div>
    </form>
  );
}
