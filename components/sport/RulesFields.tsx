'use client';

import { useId } from 'react';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { SPORTS, type Rules, type Sport } from '@/convex/lib/sports';

/** Rules while they are being typed, so a field can be empty for a moment. */
export type RulesDraft = {
  kind: Rules['kind'];
  bestOf: number;
  setPoints: string;
  lastSetPoints: string;
  overs: string;
  wickets: string;
};

const SETS = SPORTS.volleyball.rules as Extract<Rules, { kind: 'sets' }>;
const INNINGS = SPORTS.cricket.rules as Extract<Rules, { kind: 'innings' }>;

export function draftOf(rules: Rules): RulesDraft {
  const sets = rules.kind === 'sets' ? rules : SETS;
  const innings = rules.kind === 'innings' ? rules : INNINGS;
  return {
    kind: rules.kind,
    bestOf: sets.bestOf,
    setPoints: String(sets.setPoints),
    lastSetPoints: String(sets.lastSetPoints),
    overs: String(innings.overs),
    wickets: String(innings.wickets),
  };
}

/** Check the result with `rulesProblem`. An empty field reads as 0, which it rejects. */
export function readDraft(d: RulesDraft): Rules {
  if (d.kind === 'sets') {
    return {
      kind: 'sets',
      bestOf: d.bestOf,
      setPoints: Number(d.setPoints),
      // Hidden for a single set, so don't let a leftover value block saving.
      lastSetPoints: Number(d.bestOf === 1 ? d.setPoints : d.lastSetPoints),
    };
  }
  if (d.kind === 'innings') return { kind: 'innings', overs: Number(d.overs), wickets: Number(d.wickets) };
  return { kind: 'points' };
}

/** Only the match rules that matter for the sport. Renders nothing when there are none. */
export function RulesFields({
  sport,
  value,
  onChange,
}: {
  sport: Sport;
  value: RulesDraft;
  onChange: (value: RulesDraft) => void;
}) {
  const id = useId();
  const number = (
    key: 'setPoints' | 'lastSetPoints' | 'overs' | 'wickets',
    label: string,
    max: number,
    hint?: string,
  ) => (
    <Field label={label} htmlFor={`${id}-${key}`} hint={hint}>
      <Input
        id={`${id}-${key}`}
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={value[key]}
        onChange={(e) => onChange({ ...value, [key]: e.target.value })}
      />
    </Field>
  );

  return (
    <div className="flex flex-col gap-4">
      {sport === 'other' && (
        <div>
          <p className="mb-1.5 font-semibold">How is it scored?</p>
          <Segmented
            label="How is it scored"
            value={value.kind === 'sets' ? 'sets' : 'points'}
            onChange={(kind) => onChange({ ...value, kind })}
            options={[
              { value: 'points', label: 'Points or goals' },
              { value: 'sets', label: 'Sets' },
            ]}
          />
        </div>
      )}
      {value.kind === 'sets' && (
        <>
          <div>
            <p className="mb-1.5 font-semibold">Match length</p>
            <Segmented
              label="Match length"
              value={String(value.bestOf)}
              onChange={(n) => onChange({ ...value, bestOf: Number(n) })}
              options={[
                { value: '1', label: 'One set' },
                { value: '3', label: 'Best of 3' },
                { value: '5', label: 'Best of 5' },
              ]}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            {number('setPoints', 'Points in a set', 99)}
            {value.bestOf > 1 && number('lastSetPoints', 'Points in the last set', 99)}
          </div>
        </>
      )}
      {value.kind === 'innings' && (
        <div className="grid grid-cols-2 gap-3">
          {number('overs', 'Overs a side', 50)}
          {number('wickets', 'Wickets a side', 10)}
        </div>
      )}
    </div>
  );
}
