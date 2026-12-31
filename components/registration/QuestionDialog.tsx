'use client';

import { useState, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ChoiceList } from '@/components/registration/ChoiceList';
import { newQuestion, toOptions, toQuestion, toQuestionDraft } from '@/components/registration/questionDraft';
import { QuestionFields, RequiredBox } from '@/components/registration/QuestionFields';
import { Button } from '@/components/ui/button';
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { hasOptions, type CustomField } from '@/convex/lib/registration';
import { same } from '@/helpers/useEdits';

/** Add a question of the organizer's own, or change one. */
export function QuestionDialog({
  trigger,
  question,
  onSave,
  onRemove,
}: {
  trigger: ReactElement;
  /** Left out for a new one. */
  question?: CustomField;
  onSave: (question: CustomField) => void;
  onRemove?: () => void;
}) {
  return (
    <DialogWithForm
      trigger={trigger}
      title={question ? 'Change the question' : 'Add a question'}
      body="Players answer it when they sign up."
      startsTyping={!question}
      form={(close) => (
        <QuestionForm
          question={question}
          onRemove={onRemove}
          onSave={(saved) => {
            onSave(saved);
            close();
          }}
        />
      )}
    />
  );
}

/** Change what players can pick as their role. */
export function RolesDialog({
  trigger,
  roles,
  onSave,
}: {
  trigger: ReactElement;
  roles: string[];
  onSave: (roles: string[]) => void;
}) {
  return (
    <DialogWithForm
      trigger={trigger}
      title="Playing role"
      body="Players pick one of these from a dropdown."
      form={(close) => (
        <RolesForm
          roles={roles}
          onSave={(saved) => {
            onSave(saved);
            close();
          }}
        />
      )}
    />
  );
}

function DialogWithForm({
  trigger,
  title,
  body,
  startsTyping = false,
  form,
}: {
  trigger: ReactElement;
  title: string;
  body: string;
  /** Puts the cursor in the first field. Leave it out when that is filled in, or a phone's keyboard covers the rest. */
  startsTyping?: boolean;
  /** Its state starts over each time the dialog opens. */
  form: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <FormDialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="outline-none" onOpenAutoFocus={startsTyping ? undefined : focusDialog}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        {form(() => setOpen(false))}
      </DialogContent>
    </FormDialog>
  );
}

function focusDialog(event: Event) {
  event.preventDefault();
  (event.currentTarget as HTMLElement).focus();
}

function QuestionForm({
  question,
  onSave,
  onRemove,
}: {
  question?: CustomField;
  onSave: (question: CustomField) => void;
  onRemove?: () => void;
}) {
  const [start] = useState(() => (question ? toQuestionDraft(question) : newQuestion()));
  const [draft, setDraft] = useState(start);
  const [showProblem, setShowProblem] = useState(false);
  const problem = questionProblem(toQuestion(draft));

  function save() {
    if (!problem) return onSave(toQuestion(draft));
    // Drawn before focus moves, so a screen reader finds the message there.
    flushSync(() => setShowProblem(true));
    document.getElementById(`${draft.id}-${problem.field}`)?.focus();
  }

  return (
    <DialogForm hasChanged={!same(draft, start)} onSubmit={save}>
      <QuestionFields
        question={draft}
        onChange={(patch) => setDraft({ ...draft, ...patch })}
        problem={showProblem ? problem : null}
      />
      <RequiredBox checked={draft.required} onChange={(required) => setDraft({ ...draft, required })} />
      <DialogFooter>
        {onRemove ? (
          <Button variant="destructive-quiet" onClick={onRemove}>
            Remove
          </Button>
        ) : (
          <CancelButton />
        )}
        <Button type="submit">{question ? 'Save question' : 'Add question'}</Button>
      </DialogFooter>
    </DialogForm>
  );
}

/** What stops a question from being asked, and where to put it right. */
function questionProblem({ label, type, options }: CustomField): { field: 'label' | 'options'; text: string } | null {
  if (!label) return { field: 'label', text: 'Write what you want to ask.' };
  if (hasOptions(type) && !options?.length) return { field: 'options', text: 'Add at least one choice.' };
  return null;
}

function RolesForm({ roles, onSave }: { roles: string[]; onSave: (roles: string[]) => void }) {
  const start = roles.join('\n');
  const [lines, setLines] = useState(start);
  return (
    <DialogForm hasChanged={lines !== start} onSubmit={() => onSave(toOptions(lines))}>
      <Field label="Choices" htmlFor="new-roles" hint="With no choices, players type their own role.">
        <ChoiceList id="new-roles" value={lines} onChange={setLines} />
      </Field>
      <DialogFooter>
        <CancelButton />
        <Button type="submit">Save choices</Button>
      </DialogFooter>
    </DialogForm>
  );
}

function CancelButton() {
  return (
    <DialogClose asChild>
      <Button variant="secondary">Cancel</Button>
    </DialogClose>
  );
}

function DialogForm({
  hasChanged,
  onSubmit,
  children,
}: {
  hasChanged: boolean;
  onSubmit: () => void;
  children: ReactNode;
}) {
  return (
    <form
      noValidate
      data-unsaved={hasChanged}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        // React passes it on to the form this dialog was opened from, which would go on to the next question.
        event.stopPropagation();
        onSubmit();
      }}
      className="flex flex-col gap-5"
    >
      {children}
    </form>
  );
}
