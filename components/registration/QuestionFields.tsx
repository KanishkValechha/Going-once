import { ChoiceList } from '@/components/registration/ChoiceList';
import { TYPE_LABEL, type QuestionDraft } from '@/components/registration/questionDraft';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, invalidProps } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { hasOptions, LIMITS, type CustomField } from '@/convex/lib/registration';

/** What a question asks and how players answer it, with the choices if it has any. */
export function QuestionFields({
  question,
  onChange,
  problem,
}: {
  question: QuestionDraft;
  onChange: (patch: Partial<QuestionDraft>) => void;
  problem?: { field: 'label' | 'options'; text: string } | null;
}) {
  const { id, label, type, options } = question;
  const errorFor = (field: 'label' | 'options') => (problem?.field === field ? problem.text : undefined);
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-[1fr_11rem]">
        <Field label="Question" htmlFor={`${id}-label`} error={errorFor('label')}>
          <Input
            id={`${id}-label`}
            value={label}
            maxLength={LIMITS.label}
            autoComplete="off"
            onChange={(e) => onChange({ label: e.target.value })}
            placeholder="Batting hand"
            {...invalidProps(`${id}-label`, errorFor('label'))}
          />
        </Field>
        <Field label="Answer type" htmlFor={`${id}-type`}>
          <Select value={type} onValueChange={(next) => onChange({ type: next as CustomField['type'] })}>
            <SelectTrigger id={`${id}-type`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(TYPE_LABEL).map(([key, text]) => (
                <SelectItem key={key} value={key}>
                  {text}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      {hasOptions(type) && (
        <Field label="Choices" htmlFor={`${id}-options`} error={errorFor('options')}>
          <ChoiceList
            id={`${id}-options`}
            value={options}
            onChange={(next) => onChange({ options: next })}
            {...invalidProps(`${id}-options`, errorFor('options'))}
          />
        </Field>
      )}
    </>
  );
}

export function RequiredBox({ checked, onChange }: { checked: boolean; onChange: (required: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
      <Checkbox checked={checked} onCheckedChange={(on) => onChange(on === true)} />
      Required
    </label>
  );
}
