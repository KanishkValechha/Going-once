import { useRef, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Pencil, Plus } from 'lucide-react';
import { Kbd } from '@/components/auction/Kbd';
import { QuestionDialog, RolesDialog } from '@/components/registration/QuestionDialog';
import {
  CHOICES,
  MAX_QUESTIONS,
  rolesOf,
  type ChoiceKey,
  type SignupChoices,
} from '@/components/registration/signupChoices';
import type { CustomField } from '@/convex/lib/registration';
import type { Sport } from '@/convex/lib/sports';
import { cn } from '@/lib/utils';

const TILE =
  'flex min-h-12 min-w-0 items-center rounded-lg border font-semibold transition-colors last:odd:col-span-2 short:min-h-11';
const PICKED = 'border-court bg-court-tint';
const FREE = 'border-input bg-surface hover:border-court';

/** Tap on what a new sign-up form should ask, besides the two things it always does, or add a question to it. */
export function SignupQuestions({
  question,
  sport,
  value,
  onChange,
  hasKeys = false,
}: {
  /** The heading above it. */
  question: ReactNode;
  sport: Sport;
  value: SignupChoices;
  onChange: (choices: SignupChoices) => void;
  /** Number keys pick a question. Only while creating a tournament. */
  hasKeys?: boolean;
}) {
  const addButton = useRef<HTMLButtonElement>(null);

  function toggle(key: ChoiceKey) {
    const isAsked = value.asks.includes(key);
    onChange({ ...value, asks: isAsked ? value.asks.filter((ask) => ask !== key) : [...value.asks, key] });
  }

  function saveQuestion(saved: CustomField) {
    const isNew = !value.questions.some(({ id }) => id === saved.id);
    const questions = isNew
      ? [...value.questions, saved]
      : value.questions.map((own) => (own.id === saved.id ? saved : own));
    onChange({ ...value, questions });
  }

  function removeQuestion(id: string) {
    flushSync(() => onChange({ ...value, questions: value.questions.filter((own) => own.id !== id) }));
    // The button that opened the dialog is gone, so a keyboard would start again at the top of the page.
    addButton.current?.focus();
  }

  return (
    <fieldset>
      <legend>{question}</legend>
      <div className="grid grid-cols-2 gap-2">
        {CHOICES.map(({ key, label }, index) => {
          const isAsked = value.asks.includes(key);
          return (
            <div
              key={key}
              className={cn(
                TILE,
                'has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-court',
                isAsked ? PICKED : FREE,
              )}
            >
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 self-stretch pr-1 pl-3 leading-tight lg:pr-3">
                <input
                  type="checkbox"
                  checked={isAsked}
                  onChange={() => toggle(key)}
                  className="size-5 shrink-0 accent-court outline-none"
                />
                <span className="flex-1">{label}</span>
                {hasKeys && <Kbd>{index + 1}</Kbd>}
              </label>
              {key === 'role' && isAsked && (
                <RolesDialog
                  trigger={
                    <button
                      aria-label="Change the roles players pick from"
                      className="flex w-11 shrink-0 items-center justify-center self-stretch rounded-r-lg border-l border-court text-court hover:bg-surface"
                    >
                      <Pencil className="size-4.5" />
                    </button>
                  }
                  roles={rolesOf(value, sport)}
                  onSave={(roles) => onChange({ ...value, roles })}
                />
              )}
            </div>
          );
        })}
        {value.questions.map((own) => (
          <QuestionDialog
            key={own.id}
            trigger={
              <button aria-label={`Change “${own.label}”`} className={cn(TILE, PICKED, 'gap-2.5 px-3 text-left')}>
                <span className="flex-1 truncate">{own.label}</span>
                <Pencil className="size-4.5 shrink-0 text-court" />
              </button>
            }
            question={own}
            onSave={saveQuestion}
            onRemove={() => removeQuestion(own.id)}
          />
        ))}
        {value.questions.length < MAX_QUESTIONS && (
          <QuestionDialog
            trigger={
              <button ref={addButton} className={cn(TILE, FREE, 'gap-2.5 border-dashed px-3 text-left text-court')}>
                <Plus className="size-5 shrink-0" />
                Add your own
              </button>
            }
            onSave={saveQuestion}
          />
        )}
      </div>
    </fieldset>
  );
}
