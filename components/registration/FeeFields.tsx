import { PayTo } from '@/components/registration/PayTo';
import { feeProblem, type SignupChoices } from '@/components/registration/signupChoices';
import { Field, FieldError, invalidProps } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

/** How much a new form charges, and where the money goes. */
export function FeeFields({
  value,
  onChange,
  isReading,
  setIsReading,
  showProblem,
}: {
  value: SignupChoices;
  onChange: (choices: SignupChoices) => void;
  isReading: boolean;
  setIsReading: (isReading: boolean) => void;
  showProblem: boolean;
}) {
  const problem = showProblem ? feeProblem(value) : null;
  return (
    <>
      <div className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-4 short:gap-y-2">
        <Field label="Fee (₹)" htmlFor="pay-feeAmount">
          <Input
            id="pay-feeAmount"
            type="number"
            required
            min={1}
            step="any"
            value={value.feeAmount}
            onChange={(e) => onChange({ ...value, feeAmount: e.target.value })}
            placeholder="200"
            {...invalidProps('pay-feeAmount', problem?.field === 'feeAmount')}
          />
        </Field>
        <PayTo
          value={value}
          onChange={(patch) => onChange({ ...value, ...patch })}
          isReading={isReading}
          setIsReading={setIsReading}
          problem={problem?.field === 'feeAmount' ? null : problem}
        />
      </div>
      {problem?.field === 'feeAmount' && <FieldError id="pay-feeAmount">{problem.text}</FieldError>}
    </>
  );
}
