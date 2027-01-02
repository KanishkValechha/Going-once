'use client';

import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowLeftRight, Undo2 } from 'lucide-react';
import { TeamBib } from '@/components/teams/TeamBib';
import { useTeamIdentity } from '@/components/teams/TeamsProvider';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { clampScore, currentPeriod, endsMatch, isSetWon, setTarget, type SetScore } from '@/convex/lib/scoring';
import { SPORTS, type Rules } from '@/convex/lib/sports';
import { NEUTRAL_BIB } from '@/helpers/bibs';
import { attempt } from '@/helpers/errors';
import { lineFit } from '@/helpers/fit';
import { sideScore, type BracketView, type Match, type Side } from '@/helpers/matches';
import { cn } from '@/lib/utils';
import type { Scoring } from './useScoring';

/** Two big buttons, one per team. For goals, baskets, raid points and sets. */
export function PointsPad({
  match,
  data,
  names,
  scoring,
  onEnd,
  onUndoStart,
}: {
  match: Match;
  data: BracketView;
  names: Record<Side, string>;
  scoring: Scoring;
  onEnd: () => void;
  onUndoStart: () => void;
}) {
  // Teams change ends, so the scorer can match the pad to what they see.
  const [flipped, setFlipped] = useState(false);
  const order: Side[] = flipped ? ['B', 'A'] : ['A', 'B'];
  const rules = data.rules;
  const matchId = match._id;
  const period = currentPeriod(match);

  return (
    <>
      {rules.kind === 'sets' && match.sets && <SetStrip sets={match.sets} rules={rules} flipped={flipped} />}
      <div className="grid grid-cols-2 gap-3">
        {order.map((side) => (
          <ScorePanel
            key={side}
            teamId={side === 'A' ? match.teamAId : match.teamBId}
            name={names[side]}
            score={Number(sideScore(match, side).main)}
            period={period}
            steps={SPORTS[data.sport].steps}
            onAdjust={(delta) =>
              void attempt(
                () => scoring.adjust({ matchId, period, side, delta }),
                'That point didn’t save. Check your connection.',
              )
            }
            onSet={(score, seen) =>
              void attempt(
                () => scoring.set({ matchId, period: seen, side, score }),
                'That score didn’t save. Try again.',
              )
            }
          />
        ))}
      </div>
      <div className="flex flex-col gap-1">
        {rules.kind === 'sets' && match.sets ? (
          <EndSet match={match} sets={match.sets} rules={rules} names={names} scoring={scoring} onEndMatch={onEnd} />
        ) : (
          <Button variant="ball" size="lg" onClick={onEnd}>
            End match
          </Button>
        )}
        <div className="flex gap-2 *:flex-1">
          <Button variant="ghost" onClick={() => setFlipped((f) => !f)}>
            <ArrowLeftRight /> Swap sides
          </Button>
          <BackButton match={match} scoring={scoring} onUndoStart={onUndoStart} />
        </div>
      </div>
    </>
  );
}

/** Takes back the last big step: the end of a set, or the start of the match. */
function BackButton({ match, scoring, onUndoStart }: { match: Match; scoring: Scoring; onUndoStart: () => void }) {
  const sets = match.sets ?? [];
  const last = sets[sets.length - 1];
  if (sets.length > 1) {
    // Once the new set has points, going back would lose them.
    if (last.a > 0 || last.b > 0) return null;
    return (
      <Button
        variant="ghost"
        onClick={() =>
          void attempt(() => scoring.reopenSet({ matchId: match._id, period: sets.length }), 'Could not go back a set')
        }
      >
        <Undo2 /> Back to set {sets.length - 1}
      </Button>
    );
  }
  return (
    <Button variant="ghost" onClick={onUndoStart}>
      <Undo2 /> Undo start
    </Button>
  );
}

type SetRules = Extract<Rules, { kind: 'sets' }>;

/** Every set in the match: finished ones with their score, then the one in play. */
function SetStrip({ sets, rules, flipped }: { sets: SetScore[]; rules: SetRules; flipped: boolean }) {
  const current = sets.length - 1;
  const target = setTarget(rules, current);
  const count = Math.max(rules.bestOf, sets.length);
  return (
    <div>
      {count > 1 && (
        <ol className="mb-2 flex gap-1.5">
          {Array.from({ length: count }, (_, i) => {
            const s = sets[i];
            const done = i < current;
            return (
              <li
                key={i}
                aria-current={i === current ? 'step' : undefined}
                className={cn(
                  'flex h-12 min-w-0 flex-1 flex-col items-center justify-center rounded-lg text-[0.8125rem] leading-tight font-semibold',
                  i === current
                    ? 'bg-court text-white'
                    : done
                      ? 'bg-surface-2'
                      : 'border border-dashed border-border text-muted-foreground',
                )}
              >
                Set {i + 1}
                {done && <span className="figure text-lg">{flipped ? `${s.b}–${s.a}` : `${s.a}–${s.b}`}</span>}
              </li>
            );
          })}
        </ol>
      )}
      <p className="text-center text-muted-foreground">First to {target}, two points clear.</p>
    </div>
  );
}

/** Turns yellow once somebody has won the set. */
function EndSet({
  match,
  sets,
  rules,
  names,
  scoring,
  onEndMatch,
}: {
  match: Match;
  sets: SetScore[];
  rules: SetRules;
  names: Record<Side, string>;
  scoring: Scoring;
  onEndMatch: () => void;
}) {
  const confirm = useConfirm();
  const number = sets.length;
  const set = sets[number - 1];
  const target = setTarget(rules, number - 1);
  const won = isSetWon(set, target);
  const finishes = endsMatch(sets, rules) || number >= rules.bestOf;
  const leader = set.a > set.b ? names.A : names.B;
  const score = `${Math.max(set.a, set.b)}–${Math.min(set.a, set.b)}`;

  async function end() {
    if (
      !won &&
      !(await confirm({
        title: `End set ${number} early?`,
        body: `It’s ${score} to ${leader}. A set normally goes to ${target}, two points clear.`,
        action: 'End set',
      }))
    )
      return;
    if (finishes) return onEndMatch();
    await attempt(() => scoring.endSet({ matchId: match._id, setNumber: number }), 'Could not end the set');
  }

  return (
    <>
      {won && (
        <p className="mb-2 text-center font-semibold" aria-live="polite">
          {leader} {finishes ? 'win the match' : `take set ${number}`}, {score}
        </p>
      )}
      <Button variant={won ? 'ball' : 'secondary'} size="lg" disabled={set.a === set.b} onClick={() => void end()}>
        {won ? (finishes ? 'End match' : `Start set ${number + 1}`) : `End set ${number} early`}
      </Button>
    </>
  );
}

/** One team's half of the pad. The big button wears the team's bib colour. */
function ScorePanel({
  teamId,
  name,
  score,
  period,
  steps,
  onAdjust,
  onSet,
}: {
  teamId?: string;
  name: string;
  score: number;
  period?: number;
  steps: number[];
  onAdjust: (delta: number) => void;
  onSet: (score: number, period?: number) => void;
}) {
  const bib = useTeamIdentity(teamId, name)?.bib ?? NEUTRAL_BIB;
  // Somebody else may end the set while a score is being typed, so it remembers which set it is for.
  const [draft, setDraft] = useState<{ text: string; period?: number } | null>(null);
  const scoreButton = useRef<HTMLButtonElement>(null);

  function commit() {
    if (draft?.text && Number(draft.text) !== score) onSet(clampScore(Number(draft.text)), draft.period);
    setDraft(null);
  }

  /** For the keyboard. After a tap elsewhere, focus belongs where the person tapped. */
  function backToScore(leaveField: () => void) {
    // The button is only back on the page once this has rendered.
    flushSync(leaveField);
    scoreButton.current?.focus();
  }

  const digits = String(score).length;
  const scoreSize = digits >= 4 ? 'text-5xl' : digits === 3 ? 'text-6xl' : 'text-7xl';

  return (
    <section aria-label={name} className="flex min-w-0 flex-col items-center gap-2 rounded-xl bg-surface-2 p-2.5">
      {/* Grows when only the other team's name needs two lines, so both scores stay level. */}
      <div className="flex w-full grow flex-col items-center gap-2 short:flex-row">
        <TeamBib id={teamId} name={name} />
        <h3 className="flex min-h-[2.6em] w-full min-w-0 items-center justify-center text-center leading-[1.3] font-semibold short:justify-start short:text-left">
          <span style={lineFit(name)} className="line-clamp-2 min-w-0 wrap-break-word">
            {name}
          </span>
        </h3>
      </div>
      {draft === null ? (
        <button
          ref={scoreButton}
          type="button"
          onClick={() => setDraft({ text: String(score), period })}
          aria-label={`${name} score ${score}. Type a score`}
          className={cn(
            'figure flex h-20 w-full items-center justify-center rounded-lg hover:bg-surface short:h-16',
            scoreSize,
          )}
        >
          <span
            key={score}
            className="animate-bid-pop underline decoration-muted-foreground decoration-dotted decoration-2 underline-offset-[0.14em]"
          >
            {score}
          </span>
        </button>
      ) : (
        <input
          autoFocus
          data-own-escape
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={4}
          value={draft.text}
          aria-label={`${name} score`}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setDraft({ ...draft, text: e.target.value.replace(/\D/g, '') })}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              // Or the same key press also presses the score button, which opens the field again.
              e.preventDefault();
              backToScore(commit);
            }
            if (e.key === 'Escape') backToScore(() => setDraft(null));
          }}
          className="figure h-20 w-full rounded-lg border-2 short:h-16 border-court bg-surface text-center text-6xl focus-visible:outline-none"
        />
      )}
      <button
        type="button"
        onClick={() => onAdjust(1)}
        aria-label={`Add 1 to ${name}`}
        style={{ backgroundColor: bib.bg, color: bib.fg }}
        className={cn(
          'figure w-full rounded-lg text-4xl select-none active:brightness-90',
          steps.length > 0 ? 'h-20 short:h-16' : 'h-24 short:h-18',
        )}
      >
        +1
      </button>
      <div className="flex w-full gap-1.5">
        {[-1, ...steps].map((d) => (
          <button
            key={d}
            type="button"
            disabled={d < 0 && score === 0}
            onClick={() => onAdjust(d)}
            aria-label={d < 0 ? `Take 1 from ${name}` : `Add ${d} to ${name}`}
            className="figure h-12 flex-1 rounded-lg border border-muted-foreground bg-surface text-xl select-none active:bg-surface-2 disabled:border-transparent disabled:bg-surface-2 disabled:text-muted-foreground"
          >
            {d < 0 ? '−1' : `+${d}`}
          </button>
        ))}
      </div>
    </section>
  );
}
