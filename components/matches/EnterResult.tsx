'use client';

import { useState } from 'react';
import { TeamBib } from '@/components/teams/TeamBib';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import {
  EMPTY_INNINGS,
  formatOvers,
  parseOvers,
  setsWon,
  type Cricket,
  type Innings,
  type SetScore,
} from '@/convex/lib/scoring';
import { SPORTS, type Rules, type Sport } from '@/convex/lib/sports';
import { lineFit } from '@/helpers/fit';
import { scoredFrom, type BracketView, type Match, type Result, type Side } from '@/helpers/matches';
import { same } from '@/helpers/useEdits';
import { cn } from '@/lib/utils';

type Names = Record<Side, string>;
type FormProps = {
  match: Match;
  names: Names;
  /** The result is null until it can be saved. `changed` is whether the fields differ from how they opened. */
  onChange: (result: Result | null, changed: boolean) => void;
};

/** Type in a finished match, for ones nobody scored live or to fix a mistake. */
export function EnterResult({
  match,
  data,
  names,
  busy,
  onSave,
  onBack,
}: {
  match: Match;
  data: BracketView;
  names: Names;
  busy: boolean;
  onSave: (result: Result, decidedFor?: Side) => void;
  onBack: () => void;
}) {
  const [result, setResult] = useState<Result | null>(() =>
    match.status === 'done' && data.rules.kind === 'points'
      ? { kind: 'points', a: match.scoreA ?? 0, b: match.scoreB ?? 0 }
      : null,
  );
  const [decidedFor, setDecidedFor] = useState<Side | undefined>(match.decidedFor);
  const [openedDecidedFor] = useState(decidedFor);
  const [scoreChanged, setScoreChanged] = useState(false);
  const level = !!result && isLevel(result);
  const askWho = level && match.stage === 'knockout';
  const valid = !!result && (!askWho || !!decidedFor);
  const changed = scoreChanged || (askWho && decidedFor !== openedDecidedFor);
  const form: FormProps = {
    match,
    names,
    onChange: (next, nextChanged) => {
      setResult(next);
      setScoreChanged(nextChanged);
    },
  };

  return (
    <form
      data-unsaved={changed && !busy}
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (result && valid && !busy) onSave(result, askWho ? decidedFor : undefined);
      }}
    >
      {data.rules.kind === 'sets' ? (
        <SetsForm {...form} rules={data.rules} />
      ) : data.rules.kind === 'innings' ? (
        <InningsForm {...form} rules={data.rules} />
      ) : (
        <PointsForm {...form} />
      )}
      {askWho && <Decider sport={data.sport} match={match} names={names} value={decidedFor} onChange={setDecidedFor} />}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="lg" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" size="lg" disabled={!valid || busy}>
          {busy ? 'Saving…' : 'Save result'}
        </Button>
      </div>
    </form>
  );
}

export function isLevel(result: Result): boolean {
  const { scoreA, scoreB } = scoredFrom(result);
  return scoreA === scoreB;
}

/** A level knockout match still sends one team through: penalties, a super over. */
export function Decider({
  sport,
  match,
  names,
  value,
  onChange,
}: {
  sport: Sport;
  match: Match;
  names: Names;
  value: Side | undefined;
  onChange: (side: Side) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">It finished level. {SPORTS[sport].decider.question}</legend>
      <div className="grid gap-2">
        {(['A', 'B'] as const).map((side) => (
          <label
            key={side}
            className={cn(
              'flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 has-focus-visible:outline-3 has-focus-visible:outline-court',
              value === side ? 'border-court bg-court-tint' : 'border-input',
            )}
          >
            <input
              type="radio"
              name="decider"
              checked={value === side}
              onChange={() => onChange(side)}
              className="size-5 shrink-0 accent-court outline-none"
            />
            <TeamBib id={side === 'A' ? match.teamAId : match.teamBId} name={names[side]} size="sm" />
            <span className="min-w-0 font-semibold wrap-anywhere">{names[side]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function NumberBox({
  value,
  onChange,
  label,
  autoFocus,
  decimal = false,
  placeholder = '0',
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  autoFocus?: boolean;
  decimal?: boolean;
  placeholder?: string;
  className?: string;
}) {
  return (
    <input
      autoFocus={autoFocus}
      inputMode={decimal ? 'decimal' : 'numeric'}
      maxLength={4}
      aria-label={label}
      placeholder={placeholder}
      value={value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => onChange(e.target.value.replace(decimal ? /[^\d.]/g : /\D/g, ''))}
      className={cn(
        'figure h-14 w-full min-w-0 rounded-lg border border-input bg-surface text-center text-3xl placeholder:font-normal placeholder:text-muted-foreground',
        className,
      )}
    />
  );
}

function PointsForm({ match, names, onChange }: FormProps) {
  const played = match.status === 'done';
  const [scores, setScores] = useState<Record<Side, string>>({
    A: played ? String(match.scoreA ?? 0) : '',
    B: played ? String(match.scoreB ?? 0) : '',
  });
  const [opened] = useState(scores);
  function set(side: Side, value: string) {
    const next = { ...scores, [side]: value };
    setScores(next);
    onChange(next.A && next.B ? { kind: 'points', a: Number(next.A), b: Number(next.B) } : null, !same(next, opened));
  }
  return (
    <div className="flex flex-col gap-3">
      {(['A', 'B'] as const).map((side, i) => (
        <label key={side} className="flex items-center gap-3">
          <TeamBib id={side === 'A' ? match.teamAId : match.teamBId} name={names[side]} />
          <span className="heading min-w-0 flex-1 text-lg wrap-anywhere">{names[side]}</span>
          <NumberBox
            autoFocus={i === 0}
            label={`${names[side]} score`}
            value={scores[side]}
            onChange={(v) => set(side, v)}
            className="h-16 w-24 text-4xl"
          />
        </label>
      ))}
    </div>
  );
}

function SetsForm({ match, names, onChange, rules }: FormProps & { rules: Extract<Rules, { kind: 'sets' }> }) {
  const saved = match.status === 'done' ? (match.sets ?? []) : [];
  const count = Math.max(rules.bestOf, saved.length);
  const [rows, setRows] = useState(() =>
    Array.from({ length: count }, (_, i) => ({ a: saved[i]?.a.toString() ?? '', b: saved[i]?.b.toString() ?? '' })),
  );
  const [opened] = useState(rows);
  const [problem, setProblem] = useState<string | null>(null);

  function set(index: number, key: 'a' | 'b', value: string) {
    const next = rows.map((r, i) => (i === index ? { ...r, [key]: value } : r));
    setRows(next);
    const read = readSets(next);
    setProblem(read.problem);
    onChange(read.sets ? { kind: 'sets', sets: read.sets } : null, !same(next, opened));
  }

  return (
    <div>
      <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-x-3 gap-y-2">
        <span />
        {(['A', 'B'] as const).map((side) => (
          <span key={side} className="flex flex-col items-center gap-1.5 text-center leading-tight font-semibold">
            <TeamBib id={side === 'A' ? match.teamAId : match.teamBId} name={names[side]} />
            <span style={lineFit(names[side])} className="line-clamp-2 wrap-anywhere">
              {names[side]}
            </span>
          </span>
        ))}
        {rows.map((r, i) => (
          <div key={i} className="contents">
            <span className="font-semibold text-muted-foreground">Set {i + 1}</span>
            <NumberBox
              autoFocus={i === 0}
              label={`Set ${i + 1}, ${names.A}`}
              placeholder="–"
              value={r.a}
              onChange={(v) => set(i, 'a', v)}
            />
            <NumberBox
              label={`Set ${i + 1}, ${names.B}`}
              placeholder="–"
              value={r.b}
              onChange={(v) => set(i, 'b', v)}
            />
          </div>
        ))}
      </div>
      <p className={cn('mt-3', problem ? 'text-warning' : 'text-muted-foreground')}>
        {problem ?? (count > 1 ? 'Leave a set empty if it wasn’t played.' : 'Points each team scored.')}
      </p>
    </div>
  );
}

function readSets(rows: { a: string; b: string }[]): { sets: SetScore[] | null; problem: string | null } {
  const played = rows.filter((r) => r.a || r.b);
  if (played.length === 0 || played.some((r) => !r.a || !r.b)) return { sets: null, problem: null };
  const sets = played.map((r) => ({ a: Number(r.a), b: Number(r.b) }));
  if (sets.some((s) => s.a === s.b)) return { sets: null, problem: 'A set can’t finish level.' };
  const won = setsWon(sets);
  if (won.a === won.b) return { sets: null, problem: 'It’s level on sets. Add the deciding set.' };
  return { sets, problem: null };
}

export type InningsText = { runs: string; wickets: string; overs: string };

/** Typed innings as numbers, or null while something is missing or out of range. */
export function readInnings(
  text: InningsText,
  limits: { overs: number; wickets: number },
): Omit<Innings, 'log'> | null {
  const balls = parseOvers(text.overs);
  if (text.runs === '' || text.wickets === '' || balls === null) return null;
  if (Number(text.wickets) > limits.wickets || balls > limits.overs * 6) return null;
  return { runs: Number(text.runs), wickets: Number(text.wickets), balls };
}

export function InningsFields({
  value,
  onChange,
  name,
  autoFocus,
}: {
  value: InningsText;
  onChange: (value: InningsText) => void;
  name: string;
  autoFocus?: boolean;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {(
        [
          ['runs', 'Runs'],
          ['wickets', 'Wickets'],
          ['overs', 'Overs'],
        ] as const
      ).map(([key, label], i) => (
        <label key={key} className="text-[0.9375rem] text-muted-foreground">
          {label}
          <NumberBox
            autoFocus={autoFocus && i === 0}
            decimal={key === 'overs'}
            label={`${name}, ${label.toLowerCase()}`}
            value={value[key]}
            onChange={(v) => onChange({ ...value, [key]: v })}
            className="mt-1 text-foreground"
          />
        </label>
      ))}
    </div>
  );
}

function InningsForm({ match, names, onChange, rules }: FormProps & { rules: Extract<Rules, { kind: 'innings' }> }) {
  const saved = match.status === 'done' ? match.cricket : undefined;
  // A saved match keeps the limits it was played under.
  const limits = saved ?? rules;
  const toText = (inn?: Innings): InningsText =>
    inn
      ? { runs: String(inn.runs), wickets: String(inn.wickets), overs: formatOvers(inn.balls) }
      : { runs: '', wickets: '', overs: '' };
  const [first, setFirst] = useState<Side>(saved?.first ?? 'A');
  const [text, setText] = useState({ A: toText(saved?.a), B: toText(saved?.b) });
  const [opened] = useState({ first, text });

  function update(nextFirst: Side, nextText: typeof text) {
    setFirst(nextFirst);
    setText(nextText);
    const a = readInnings(nextText.A, limits);
    const b = readInnings(nextText.B, limits);
    const cricket: Cricket | null =
      a && b
        ? {
            first: nextFirst,
            innings: 2,
            overs: limits.overs,
            wickets: limits.wickets,
            a: { ...EMPTY_INNINGS, ...a },
            b: { ...EMPTY_INNINGS, ...b },
          }
        : null;
    onChange(cricket && { kind: 'innings', cricket }, !same({ first: nextFirst, text: nextText }, opened));
  }

  const order: Side[] = first === 'A' ? ['A', 'B'] : ['B', 'A'];
  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mb-1.5 font-semibold">Who batted first?</p>
        <Segmented
          label="Who batted first"
          value={first}
          onChange={(side) => update(side, text)}
          options={[
            { value: 'A', label: names.A },
            { value: 'B', label: names.B },
          ]}
        />
      </div>
      {order.map((side, i) => (
        <div key={side} className="flex flex-col gap-2">
          <p className="flex items-center gap-2.5">
            <TeamBib id={side === 'A' ? match.teamAId : match.teamBId} name={names[side]} size="sm" />
            <span className="heading min-w-0 text-lg wrap-anywhere">{names[side]}</span>
          </p>
          <InningsFields
            autoFocus={i === 0}
            name={names[side]}
            value={text[side]}
            onChange={(v) => update(first, { ...text, [side]: v })}
          />
        </div>
      ))}
      <p className="text-muted-foreground">
        Up to {limits.wickets} wickets and {limits.overs} overs. Write nine overs and two balls as 9.2.
      </p>
    </div>
  );
}
