'use client';

import { useRef, useState } from 'react';
import { Pencil, Undo2 } from 'lucide-react';
import { TeamBib } from '@/components/teams/TeamBib';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import {
  battingSide,
  formatOvers,
  inningsOf,
  isAllOut,
  isInningsOver,
  otherSide,
  parseOvers,
  thisOver,
  type Cricket,
  type Innings,
} from '@/convex/lib/scoring';
import { attempt } from '@/helpers/errors';
import { chaseLine, resultLine, sideScore, type Match, type Side } from '@/helpers/matches';
import { useEdits } from '@/helpers/useEdits';
import { cn } from '@/lib/utils';
import { InningsFields, readInnings, type InningsText } from './EnterResult';
import type { Scoring } from './useScoring';

const RUNS = [0, 1, 2, 3, 4, 6];

const wait = (ms: number) => new Promise<true>((done) => setTimeout(() => done(true), ms));

/** Ball by ball for the side batting. One tap per delivery. */
export function CricketPad({
  match,
  cricket: c,
  names,
  scoring,
  onEnd,
  onUndoStart,
}: {
  match: Match;
  cricket: Cricket;
  names: Record<Side, string>;
  scoring: Scoring;
  onEnd: () => void;
  onUndoStart: () => void;
}) {
  const confirm = useConfirm();
  const [noBallIn, setNoBallIn] = useState<Cricket['innings'] | null>(null);
  const [correcting, setCorrecting] = useState(false);
  const [goingBack, setGoingBack] = useState(false);
  const side = battingSide(c);
  const other = otherSide(side);
  const inn = inningsOf(c, side);
  const over = isInningsOver(c);
  const matchId = match._id;
  const period = c.innings;
  // Somebody else may change the innings between No ball and the runs off it.
  const noBall = noBallIn === period;

  const ball = (code: string) => {
    setNoBallIn(null);
    void attempt(() => scoring.ball({ matchId, period, code }), 'That ball didn’t save. Check your connection.');
  };

  async function changeInnings(innings: 1 | 2) {
    await attempt(() => scoring.changeInnings({ matchId, innings }), 'Could not change the innings');
  }

  /** "Undo start" takes the place of this button, so a quick second tap must not reach it. */
  async function backToFirstInnings() {
    setGoingBack(true);
    await Promise.all([changeInnings(1), wait(500)]);
    setGoingBack(false);
  }

  async function finish() {
    if (
      !over &&
      !(await confirm({
        title: c.innings === 1 ? 'End this innings early?' : 'End the match early?',
        body: `${names[side]} have faced ${formatOvers(inn.balls)} of ${c.overs} overs.`,
        action: c.innings === 1 ? 'End innings' : 'End match',
      }))
    )
      return;
    if (c.innings === 1) await changeInnings(2);
    else onEnd();
  }

  if (correcting) {
    return (
      <CorrectScore
        // The other side coming in to bat is a different score to correct.
        key={side}
        cricket={c}
        innings={inn}
        name={names[side]}
        onBack={() => setCorrecting(false)}
        onSave={async (next) => {
          const saving = attempt(() => scoring.correct({ matchId, period, ...next }), 'Could not correct the score');
          // A quick second tap on Save must not land on the pad and count as a wicket.
          await wait(500);
          // A refused score stays here to try again. Scoring goes on without an answer when the connection is gone.
          return await Promise.race([saving, wait(1000)]);
        }}
      />
    );
  }

  const first = sideScore(match, other);
  return (
    <>
      <div className="court shrink-0 rounded-xl p-4 short:p-3">
        <div className="flex items-center gap-3">
          <TeamBib id={side === 'A' ? match.teamAId : match.teamBId} name={names[side]} />
          <p className="heading min-w-0 flex-1 text-lg wrap-anywhere">{names[side]}</p>
          <button
            type="button"
            onClick={() => setCorrecting(true)}
            aria-label="Correct the score"
            className="-m-1 flex size-11 items-center justify-center rounded-lg text-white/85 hover:bg-white/14"
          >
            <Pencil className="size-5" />
          </button>
        </div>
        <p className="mt-2 flex items-baseline gap-3 short:mt-1" aria-live="polite">
          <span key={`${inn.runs}/${inn.wickets}`} className="figure animate-bid-pop text-7xl text-ball short:text-5xl">
            {inn.runs}/{inn.wickets}
          </span>
          <span className="text-lg text-white/90 tabular-nums">
            {formatOvers(inn.balls)} of {c.overs} overs
          </span>
        </p>
        <div className="mt-2 short:mt-1 short:flex short:flex-wrap short:justify-between short:gap-x-3">
          <p className="font-semibold">{chaseLine(c)}</p>
          {c.innings === 2 && (
            <p className="text-white/85">
              {names[other]} {first.main} <span className="short:hidden">({first.note})</span>
            </p>
          )}
        </div>
        <ThisOver innings={inn} className="short:mt-1.5" />
      </div>

      {over ? (
        <p className="text-center font-semibold" aria-live="polite">
          {c.innings === 2
            ? resultLine(names.A, names.B, match, 'cricket')
            : isAllOut(c, side)
              ? 'All out.'
              : 'That’s the overs done.'}
        </p>
      ) : (
        <div>
          {noBall && <p className="mb-2 text-center font-semibold">Runs off the no ball, on top of the 1?</p>}
          <div className="grid grid-cols-3 gap-2">
            {RUNS.map((n) => (
              <PadKey
                key={n}
                onClick={() => ball(noBall ? `nb${n}` : String(n))}
                label={`${n} ${n === 1 ? 'run' : 'runs'}`}
                className={n >= 4 ? 'border-court bg-court-tint text-court' : undefined}
              >
                {n}
              </PadKey>
            ))}
            {noBall ? (
              <Button variant="secondary" className="col-span-3 h-13 short:h-12" onClick={() => setNoBallIn(null)}>
                Not a no ball
              </Button>
            ) : (
              <>
                <PadKey small onClick={() => ball('wd')}>
                  Wide
                </PadKey>
                <PadKey small onClick={() => setNoBallIn(period)}>
                  No ball
                </PadKey>
                <PadKey
                  small
                  onClick={() => ball('W')}
                  className="border-destructive bg-destructive-tint text-destructive"
                >
                  Wicket
                </PadKey>
              </>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1">
        {/* Undo is the one people reach for. Ending something sits apart from it, and quiet until it's time. */}
        <div className="flex flex-col gap-2 short:gap-1">
          <Button
            variant="secondary"
            size="lg"
            disabled={inn.log.length === 0}
            onClick={() =>
              void attempt(
                () => scoring.undoBall({ matchId, period }),
                'Could not undo that ball. Check your connection.',
              )
            }
          >
            <Undo2 /> Undo ball
          </Button>
          <Button variant={over ? 'ball' : 'ghost'} size={over ? 'lg' : 'default'} onClick={() => void finish()}>
            <span className="truncate">
              {c.innings === 1 ? (over ? 'Start the chase' : 'End innings') : 'End match'}
            </span>
          </Button>
        </div>
        {c.innings === 1 ? (
          <Button variant="ghost" disabled={goingBack} onClick={onUndoStart}>
            Undo start
          </Button>
        ) : (
          inn.balls === 0 &&
          inn.runs === 0 && (
            <Button variant="ghost" onClick={() => void backToFirstInnings()}>
              Back to the first innings
            </Button>
          )
        )}
      </div>
    </>
  );
}

function PadKey({
  onClick,
  label,
  small = false,
  className,
  children,
}: {
  onClick: () => void;
  label?: string;
  small?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        'rounded-lg border border-input bg-surface select-none active:brightness-95',
        small ? 'h-13 text-lg font-semibold short:h-12' : 'figure h-16 text-3xl short:h-13',
        className,
      )}
    >
      {children}
    </button>
  );
}

const ballText = (code: string) => (code.startsWith('nb') ? (code === 'nb0' ? 'nb' : `nb${code[2]}`) : code);

/** The deliveries of the over being bowled, on a blue panel. */
function ThisOver({ innings, className }: { innings: Innings; className?: string }) {
  const balls = thisOver(innings);
  return (
    <span className={cn('mt-3 flex min-h-8 flex-wrap items-center gap-1.5', className)}>
      <span className="mr-1 text-[0.9375rem] text-white/85">This over</span>
      {balls.length === 0 && <span className="text-white/85">–</span>}
      {balls.map((code, i) => (
        <span
          key={i}
          className={cn(
            'figure flex h-8 min-w-8 items-center justify-center rounded-full px-1.5 text-base',
            code === 'W' ? 'bg-live text-white' : code === '4' || code === '6' ? 'bg-ball text-ink' : 'bg-white/16',
          )}
        >
          {ballText(code)}
        </span>
      ))}
    </span>
  );
}

function CorrectScore({
  cricket,
  innings,
  name,
  onSave,
  onBack,
}: {
  cricket: Cricket;
  innings: Innings;
  name: string;
  onSave: (next: { runs: number; wickets: number; balls: number }) => Promise<boolean>;
  onBack: () => void;
}) {
  const confirm = useConfirm();
  const saved: InningsText = {
    runs: String(innings.runs),
    wickets: String(innings.wickets),
    overs: formatOvers(innings.balls),
  };
  const {
    form: text,
    set,
    changed,
    resolve,
    send,
  } = useEdits(saved, {
    runs: ['Runs', (v) => v],
    wickets: ['Wickets', (v) => v],
    overs: ['Overs', (v) => v],
  });
  const next = readInnings(text, cricket);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  /** Not once this form is gone: the other side may have come in to bat, and the form for their score is open now. */
  function close() {
    if (form.current) onBack();
  }

  async function save() {
    if (!next) return;
    const edits = await resolve(confirm);
    const score = edits && readInnings(edits.form, cricket);
    if (!score) return;
    setBusy(true);
    // Saving clears the balls so far, so don't when there is nothing to correct.
    if (JSON.stringify(score) === JSON.stringify(readInnings(edits.saved, cricket))) {
      await wait(500); // For a second tap, as above.
      return close();
    }
    // The pad shows the new score before the server agrees. `send` keeps what was typed in case it doesn't.
    const ok = await send(edits.changed, () => onSave(score));
    setBusy(false);
    if (ok) close();
  }

  return (
    <form
      ref={form}
      data-unsaved={!busy && Object.keys(changed).length > 0}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4">
        <p className="heading text-lg">Correct the score for {name}</p>
        <InningsFields value={text} onChange={set} name={name} />
        <p className="text-muted-foreground">
          {parseOvers(text.overs) === null
            ? 'Write overs like 9.2, for nine overs and two balls.'
            : `Up to ${cricket.wickets} wickets and ${cricket.overs} overs.`}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="lg" onClick={onBack}>
            Back
          </Button>
          <Button type="submit" size="lg" disabled={!next}>
            {busy ? 'Saving…' : 'Save score'}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
