import type { ReactNode } from 'react';
import { Kbd } from '@/components/auction/Kbd';
import { CHOICES, type ChoiceKey, type SignupChoices } from '@/components/registration/signupChoices';
import { cn } from '@/lib/utils';

/** Tap on what a new sign-up form should ask, besides the two things it always does. */
export function SignupQuestions({
  question,
  value,
  onChange,
  hasKeys = false,
}: {
  /** The heading above it. */
  question: ReactNode;
  value: SignupChoices;
  onChange: (choices: SignupChoices) => void;
  /** Number keys pick a question. Only while creating a tournament. */
  hasKeys?: boolean;
}) {
  function toggle(key: ChoiceKey) {
    const isAsked = value.asks.includes(key);
    onChange({ ...value, asks: isAsked ? value.asks.filter((ask) => ask !== key) : [...value.asks, key] });
  }

  return (
    <fieldset>
      <legend>{question}</legend>
      <div className="grid grid-cols-2 gap-2">
        {CHOICES.map(({ key, label }, i) => {
          const isAsked = value.asks.includes(key);
          return (
            <label
              key={key}
              className={cn(
                'flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 font-semibold transition-colors last:odd:col-span-2 short:min-h-11 short:py-1 has-focus-visible:outline-3 has-focus-visible:outline-court',
                isAsked ? 'border-court bg-court-tint' : 'border-input bg-surface hover:border-court',
              )}
            >
              <input
                type="checkbox"
                checked={isAsked}
                onChange={() => toggle(key)}
                className="size-5 shrink-0 accent-court outline-none"
              />
              <span className="flex-1">
                {label}
                {key === 'fee' && <span className="font-normal text-muted-foreground"> by UPI</span>}
              </span>
              {hasKeys && <Kbd>{i + 1}</Kbd>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
