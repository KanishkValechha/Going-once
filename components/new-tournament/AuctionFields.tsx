import { Field, FieldError, invalidProps } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { auctionProblem, type Answers } from './answers';

const FIELDS = [
  { key: 'purse', label: 'Purse' },
  { key: 'squad', label: 'Squad size' },
  { key: 'bidStep', label: 'Bid step' },
] as const;

/** The three auction numbers side by side, with room for one message under them. */
export function AuctionFields({
  answers,
  change,
  showProblem,
}: {
  answers: Answers;
  change: (patch: Partial<Answers>) => void;
  showProblem: boolean;
}) {
  const problem = showProblem ? auctionProblem(answers) : null;
  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        {FIELDS.map(({ key, label }) => (
          <Field key={key} label={label} htmlFor={`new-${key}`}>
            <Input
              id={`new-${key}`}
              type="number"
              min={1}
              value={answers[key]}
              onChange={(e) => change({ [key]: e.target.value })}
              className="h-13 text-lg font-semibold"
              {...invalidProps(`new-${key}`, problem?.field === key)}
            />
          </Field>
        ))}
      </div>
      {problem && <FieldError id={`new-${problem.field}`}>{problem.text}</FieldError>}
    </>
  );
}
