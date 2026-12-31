'use client';

import { useState } from 'react';
import { Lock, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { TeamBib } from '@/components/teams/TeamBib';
import { LiveBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormDialog } from '@/components/ui/form-dialog';
import { currentPeriod } from '@/convex/lib/scoring';
import { ignoreSecondTap } from '@/helpers/doubleTap';
import { attempt } from '@/helpers/errors';
import {
  knockoutChangeLine,
  lockReason,
  matchLabel,
  resultLine,
  resultOf,
  scoredFrom,
  sideName,
  sideScore,
  winningSide,
  type BracketView,
  type Match,
  type Result,
  type Side,
} from '@/helpers/matches';
import { cn } from '@/lib/utils';
import type { Id } from '@/types';
import { CricketPad } from './CricketPad';
import { Decider, EnterResult, isLevel } from './EnterResult';
import { PointsPad } from './PointsPad';
import { useScoring } from './useScoring';

const SIDES = ['A', 'B'] as const;

/**
 * Opens the score pad for a match. Returns the opener and the pad itself:
 * `const { openMatch, pad } = useScorePad(data)`.
 * Until the page is `connected` the pad only says so, because points tapped before that would not show up.
 */
export function useScorePad(data: BracketView | null | undefined, connected = true) {
  const [shown, setShown] = useState<{ matchId: Id<'matches'>; open: boolean } | null>(null);
  const match = data?.matches.find((m) => m._id === shown?.matchId);

  /** Only the pad of this match. A result can be answered late, when another match is already open. */
  function close(matchId: Id<'matches'>) {
    setShown((now) => (now?.matchId === matchId ? { matchId, open: false } : now));
  }

  return {
    openMatch: (m: Match) => setShown({ matchId: m._id, open: true }),
    pad: (
      <FormDialog open={!!shown?.open && !!match} onOpenChange={() => match && close(match._id)}>
        {data && match && (
          <DialogContent className="short:gap-3">
            {connected ? (
              <ScorePad key={match._id} match={match} data={data} onClose={() => close(match._id)} />
            ) : (
              <DialogHeader>
                <DialogTitle>Not connected yet</DialogTitle>
                <DialogDescription>This opens once you’re connected.</DialogDescription>
              </DialogHeader>
            )}
          </DialogContent>
        )}
      </FormDialog>
    ),
  };
}

type Mode = 'main' | 'enter' | 'edit' | 'confirm';

type PadProps = { match: Match; data: BracketView; onClose: () => void };

/** The pad for one match. Starts over if its teams are swapped, so a score never goes to the wrong ones. */
function ScorePad(props: PadProps) {
  const teams = `${props.match.teamAId}-${props.match.teamBId}`;
  const [opened] = useState(teams);
  return <MatchPad key={teams} newTeams={teams !== opened} {...props} />;
}

/** One match from start to result. The pad in the middle depends on the sport. */
function MatchPad({ match, data, newTeams, onClose }: PadProps & { newTeams: boolean }) {
  const [mode, setMode] = useState<Mode>('main');
  const scoring = useScoring();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  const names = { A: sideName(match, 'A', data.matches), B: sideName(match, 'B', data.matches) };
  const locked = match.status === 'done' ? lockReason(match, data) : null;

  const teams = { a: match.teamAId, b: match.teamBId };

  async function save(result: Result, decidedFor?: Side) {
    setBusy(true);
    let change: Awaited<ReturnType<typeof scoring.record>> = null;
    const ok = await attempt(async () => {
      change = await scoring.record({
        matchId: match._id,
        result,
        decidedFor,
        teams,
        fromRunningScore: mode !== 'edit',
        period: mode === 'confirm' ? currentPeriod(match) : undefined,
      });
    }, 'Could not save the result. Try again.');
    setBusy(false);
    if (!ok) return;
    toast.success(
      `Result saved. ${resultLine(names.A, names.B, scoredFrom(result, decidedFor), data.sport)}.`,
      change ? { description: knockoutChangeLine(change, data), duration: 8000 } : undefined,
    );
    onClose();
  }

  function askIfFinal() {
    ignoreSecondTap();
    setMode('confirm');
  }

  async function start(battingFirst?: Side) {
    setBusy(true);
    await attempt(() => scoring.start({ matchId: match._id, battingFirst, teams }), 'Could not start the match');
    setBusy(false);
  }

  async function undoStart() {
    const [a, b] = SIDES.map((side) => sideScore(match, side));
    const scored = match.cricket
      ? match.cricket.a.balls + match.cricket.b.balls + match.cricket.a.runs + match.cricket.b.runs > 0
      : a.main !== '0' || b.main !== '0';
    if (
      scored &&
      !(await confirm({
        title: 'Clear this score?',
        body: `The score so far will be cleared and ${names.A} against ${names.B} goes back to not started.`,
        action: 'Clear score',
        destructive: true,
      }))
    )
      return;
    setBusy(true);
    const ok = await attempt(
      () => scoring.cancel({ matchId: match._id, period: currentPeriod(match) }),
      'Could not undo the start',
    );
    setBusy(false);
    if (ok) setMode('main');
  }

  const scoringNow = match.isLive && mode === 'main';
  const header = (title: string) => (
    <DialogHeader>
      <DialogTitle className="flex items-center gap-2.5">
        {title} {scoringNow && <LiveBadge />}
      </DialogTitle>
      <DialogDescription className={cn(scoringNow && 'short:sr-only')}>
        {matchLabel(match, data.matches)}
      </DialogDescription>
    </DialogHeader>
  );

  // A score typed for a match that somebody else finishes meanwhile makes way for the saved one.
  if ((mode === 'enter' && match.status !== 'done') || mode === 'edit') {
    return (
      <>
        {header(mode === 'edit' ? 'Edit result' : 'Final score')}
        <EnterResult
          match={match}
          data={data}
          names={names}
          busy={busy}
          onSave={(result, decidedFor) => void save(result, decidedFor)}
          onBack={() => setMode('main')}
        />
      </>
    );
  }

  if (match.status === 'done') {
    return (
      <>
        {header('Final score')}
        <FinalScore match={match} data={data} names={names} />
        {locked ? (
          <p className="flex gap-2 text-muted-foreground">
            <Lock className="mt-0.5 size-5 shrink-0" aria-hidden /> {locked}
          </p>
        ) : (
          <Button variant="secondary" size="lg" onClick={() => setMode('edit')}>
            <Pencil /> Edit result
          </Button>
        )}
      </>
    );
  }

  if (!match.isLive) {
    const cricket = data.rules.kind === 'innings';
    return (
      <>
        {header(cricket ? 'Who bats first?' : 'Ready to play')}
        {newTeams && (
          <p role="status" className="text-warning">
            An earlier result or the points for a win changed, so this match has new teams.
          </p>
        )}
        <div className="flex flex-col gap-3">
          {SIDES.map((side) => {
            const id = side === 'A' ? match.teamAId : match.teamBId;
            const team = (
              <>
                <TeamBib id={id} name={names[side]} />
                <span className="heading min-w-0 flex-1 text-left text-lg wrap-anywhere">{names[side]}</span>
              </>
            );
            return cricket ? (
              <button
                key={side}
                type="button"
                disabled={busy}
                onClick={() => void start(side)}
                className="flex min-h-16 items-center gap-3 rounded-xl border-2 border-input px-4 py-2 transition-colors hover:border-court hover:bg-court-tint disabled:border-transparent disabled:bg-surface-2 disabled:text-muted-foreground"
              >
                {team}
                <span className="font-semibold text-court">Bat first</span>
              </button>
            ) : (
              <p key={side} className="flex items-center gap-3">
                {team}
              </p>
            );
          })}
        </div>
        <div className="flex flex-col gap-2">
          {!cricket && (
            <Button variant="ball" size="xl" disabled={busy} onClick={() => void start()}>
              Start match
            </Button>
          )}
          <Button variant="ghost" onClick={() => setMode('enter')}>
            Just enter the final score
          </Button>
        </div>
      </>
    );
  }

  if (mode === 'confirm') {
    return (
      <>
        {header('Is this the final score?')}
        <ConfirmResult
          match={match}
          data={data}
          names={names}
          busy={busy}
          onSave={(decidedFor) => void save(resultOf(match), decidedFor)}
          onBack={() => setMode('main')}
        />
      </>
    );
  }

  const pad = { match, names, scoring, onEnd: askIfFinal, onUndoStart: () => void undoStart() };
  return (
    <>
      {header('Keep the score')}
      {match.cricket ? <CricketPad {...pad} cricket={match.cricket} /> : <PointsPad {...pad} data={data} />}
    </>
  );
}

function ConfirmResult({
  match,
  data,
  names,
  busy,
  onSave,
  onBack,
}: {
  match: Match;
  data: BracketView;
  names: Record<Side, string>;
  busy: boolean;
  onSave: (decidedFor?: Side) => void;
  onBack: () => void;
}) {
  const [decidedFor, setDecidedFor] = useState<Side>();
  const result = resultOf(match);
  const askWho = match.stage === 'knockout' && isLevel(result);
  const preview: Match = { ...match, ...scoredFrom(result, decidedFor), isLive: undefined, status: 'done' };
  return (
    <>
      <FinalScore match={preview} data={data} names={names} hideLine={askWho && !decidedFor} />
      {askWho && <Decider sport={data.sport} match={match} names={names} value={decidedFor} onChange={setDecidedFor} />}
      <div data-unsaved={askWho && !!decidedFor && !busy} className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="lg" onClick={onBack}>
          Keep playing
        </Button>
        <Button variant="ball" size="lg" disabled={busy || (askWho && !decidedFor)} onClick={() => onSave(decidedFor)}>
          {busy ? 'Saving…' : 'Save result'}
        </Button>
      </div>
    </>
  );
}

function FinalScore({
  match,
  data,
  names,
  hideLine = false,
}: {
  match: Match;
  data: BracketView;
  names: Record<Side, string>;
  hideLine?: boolean;
}) {
  const winner = winningSide(match);
  return (
    <div>
      <div className="flex flex-col divide-y divide-border rounded-xl border border-border px-4">
        {SIDES.map((side) => {
          const lost = !!winner && winner !== side;
          const score = sideScore(match, side);
          return (
            <div key={side} className="flex items-center gap-3 py-3">
              <TeamBib id={side === 'A' ? match.teamAId : match.teamBId} name={names[side]} />
              <p className={cn('heading min-w-0 flex-1 text-lg wrap-anywhere', lost && 'text-muted-foreground')}>
                {names[side]}
              </p>
              <p className="text-right">
                <span className={cn('figure block text-5xl', lost && 'text-muted-foreground')}>{score.main}</span>
                {score.note && <span className="mt-1 block text-muted-foreground tabular-nums">{score.note}</span>}
              </p>
            </div>
          );
        })}
      </div>
      {match.sets && match.sets.length > 1 && (
        <p className="mt-3 text-center text-muted-foreground tabular-nums">
          {match.sets.map((s) => `${s.a}–${s.b}`).join(', ')}
        </p>
      )}
      {!hideLine && <p className="mt-3 text-center font-semibold">{resultLine(names.A, names.B, match, data.sport)}</p>}
    </div>
  );
}
