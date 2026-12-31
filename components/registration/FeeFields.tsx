import { feeProblem, type SignupChoices } from '@/components/registration/signupChoices';
import { Field, FieldError, invalidProps } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { LIMITS } from '@/convex/lib/registration';

/** How much a new form charges, and where the money goes. */
export function FeeFields({
  value,
  onChange,
  showProblem,
}: {
  value: SignupChoices;
  onChange: (choices: SignupChoices) => void;
  showProblem: boolean;
}) {
  const problem = showProblem ? feeProblem(value) : null;
  return (
    <>
      <div className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-4 short:gap-y-2">
        <Field label="Fee (₹)" htmlFor="new-feeAmount">
          <Input
            id="new-feeAmount"
            type="number"
            required
            min={1}
            step="any"
            value={value.feeAmount}
            onChange={(e) => onChange({ ...value, feeAmount: e.target.value })}
            placeholder="200"
            {...invalidProps('new-feeAmount', problem?.field === 'feeAmount')}
          />
        </Field>
        <Field label="Your UPI ID" htmlFor="new-upiId">
          <Input
            id="new-upiId"
            required
            value={value.upiId}
            onChange={(e) => onChange({ ...value, upiId: e.target.value })}
            placeholder="name@bank"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            {...invalidProps('new-upiId', problem?.field === 'upiId')}
          />
        </Field>
        <Field label="Name on that account" htmlFor="new-payeeName" className="col-span-2">
          <Input
            id="new-payeeName"
            value={value.payeeName}
            maxLength={LIMITS.name}
            onChange={(e) => onChange({ ...value, payeeName: e.target.value })}
            placeholder="Optional"
            autoComplete="off"
          />
        </Field>
      </div>
      {problem && <FieldError id={`new-${problem.field}`}>{problem.text}</FieldError>}
    </>
  );
}
