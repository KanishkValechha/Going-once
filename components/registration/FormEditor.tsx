'use client';

import { useEffect, useState } from 'react';
import { useMutation } from 'convex/react';
import { ArrowDown, ArrowUp, Eye, Lock, Plus, Trash2 } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import type { Doc } from '@/convex/_generated/dataModel';
import { cleanConfig, LIMITS, type CustomField, type FieldMode, type FormConfig } from '@/convex/lib/registration';
import { RegistrationForm } from '@/components/registration/RegistrationForm';
import { useTournament } from '@/components/shell/TournamentContext';
import { useSport } from '@/components/sport/SportProvider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { useConfirm } from '@/components/ui/confirm';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { FormSection } from '@/components/ui/form-section';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { SPORTS } from '@/convex/lib/sports';
import { errorMessage } from '@/helpers/errors';
import { cn } from '@/lib/utils';

const TYPE_LABEL: Record<CustomField['type'], string> = {
  text: 'Short answer',
  textarea: 'Long answer',
  number: 'Number',
  date: 'Date',
  select: 'Pick one',
  multiselect: 'Pick several',
  checkbox: 'Tick box',
};
const MODE_LABEL: Record<FieldMode, string> = { required: 'Required', optional: 'Optional', off: 'Don’t ask' };

// Inputs hold text while being edited, so numbers, dates and option lists stay
// as typed until the form is saved.
type QuestionDraft = Omit<CustomField, 'options' | 'helpText'> & { helpText: string; options: string };
type FormDraft = {
  description: string;
  closesAt: string;
  maxPlayers: string;
  feeAmount: string;
  upiId: string;
  payeeName: string;
  utrMode: FieldMode;
  screenshotMode: FieldMode;
  photoMode: FieldMode;
  roleMode: FieldMode;
  roleOptions: string;
  questions: QuestionDraft[];
};

/** A timestamp as the local time a `datetime-local` input expects. */
function toLocalInput(ms: number): string {
  const date = new Date(ms);
  return new Date(ms - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function toDraft(form: FormConfig): FormDraft {
  return {
    description: form.description ?? '',
    closesAt: form.closesAt !== undefined ? toLocalInput(form.closesAt) : '',
    maxPlayers: form.maxPlayers !== undefined ? String(form.maxPlayers) : '',
    feeAmount: form.feeAmount !== undefined ? String(form.feeAmount) : '',
    upiId: form.upiId ?? '',
    payeeName: form.payeeName ?? '',
    utrMode: form.utrMode,
    screenshotMode: form.screenshotMode,
    photoMode: form.photoMode,
    roleMode: form.roleField.mode,
    roleOptions: form.roleField.options.join('\n'),
    // Spelled out so two drafts with the same settings always read the same as JSON.
    questions: form.customFields.map((field) => ({
      id: field.id,
      label: field.label,
      type: field.type,
      required: field.required,
      helpText: field.helpText ?? '',
      options: field.options?.join('\n') ?? '',
    })),
  };
}

/** Turn the draft into settings, throwing a readable error if something is wrong. */
function toConfig(draft: FormDraft): FormConfig {
  const number = (text: string) => (text.trim() ? Number(text.replace(/[,₹\s]/g, '') || NaN) : undefined);
  return cleanConfig({
    description: draft.description,
    closesAt: draft.closesAt ? new Date(draft.closesAt).getTime() : undefined,
    maxPlayers: number(draft.maxPlayers),
    feeAmount: number(draft.feeAmount),
    upiId: draft.upiId,
    payeeName: draft.payeeName,
    utrMode: draft.utrMode,
    screenshotMode: draft.screenshotMode,
    photoMode: draft.photoMode,
    roleField: { mode: draft.roleMode, options: draft.roleOptions.split('\n') },
    customFields: draft.questions.map((question) => ({ ...question, options: question.options.split('\n') })),
  });
}

/**
 * Unsaved edits by form, so a look at another screen doesn't throw them away.
 * `base` is the saved form they started from, to notice if someone changed it since.
 */
const unsaved = new Map<string, { draft: FormDraft; base: string }>();

export const hasUnsavedEdits = (formId: string) => unsaved.has(formId);

/** Lets organizers choose what the registration form asks and how the entry fee is paid. */
export function FormEditor({ form }: { form: Doc<'registrationForms'> }) {
  const { tournament } = useTournament();
  const { roles } = SPORTS[useSport()];
  const save = useMutation(api.registrationForms.save);
  const confirm = useConfirm();
  const [draft, setDraft] = useState(() => unsaved.get(form._id)?.draft ?? toDraft(form));
  const [isDirty, setIsDirty] = useState(() => unsaved.has(form._id));
  const savedConfig = JSON.stringify(toDraft(form));
  const [syncedConfig, setSyncedConfig] = useState(() => unsaved.get(form._id)?.base ?? savedConfig);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<FormConfig | null>(null);

  // Pick up a co-organizer's changes, so saving here doesn't undo them. Never
  // while there are unsaved edits or a save that may still fail.
  if (!isDirty && !saving && savedConfig !== syncedConfig) {
    setSyncedConfig(savedConfig);
    setDraft(toDraft(form));
  }

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  function change(patch: Partial<FormDraft>) {
    const next = { ...draft, ...patch };
    setDraft(next);
    unsaved.set(form._id, { draft: next, base: syncedConfig });
    setIsDirty(true);
    setError(null);
  }
  function changeQuestion(id: string, patch: Partial<QuestionDraft>) {
    change({ questions: draft.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)) });
  }
  function moveQuestion(index: number, by: 1 | -1) {
    const questions = [...draft.questions];
    [questions[index], questions[index + by]] = [questions[index + by], questions[index]];
    change({ questions });
  }
  function addQuestion() {
    const id = `q_${crypto.randomUUID()}`;
    change({
      questions: [...draft.questions, { id, label: '', type: 'text', required: false, helpText: '', options: '' }],
    });
  }

  async function handleSave() {
    if (savedConfig !== syncedConfig) {
      const ok = await confirm({
        title: 'Replace the other changes?',
        body: 'Someone else saved this form while you were editing. Saving yours undoes their changes. To keep theirs, cancel and reload this page.',
        action: 'Save mine',
        destructive: true,
      });
      if (!ok) return;
    }
    setSaving(true);
    // Cleared up front so an edit made while saving still counts as unsaved.
    setIsDirty(false);
    setError(null);
    try {
      const config = toConfig(draft);
      await save({ tournamentId: form.tournamentId, config });
      const base = JSON.stringify(toDraft(config));
      setSyncedConfig(base);
      const later = unsaved.get(form._id);
      if (later?.draft === draft) {
        unsaved.delete(form._id);
        setDraft(toDraft(config));
      } else if (later) unsaved.set(form._id, { ...later, base });
    } catch (e) {
      setIsDirty(true);
      setError(errorMessage(e, 'Could not save the form. Check your connection and try again.'));
    } finally {
      setSaving(false);
    }
  }

  function openPreview() {
    setError(null);
    try {
      setPreview(toConfig(draft));
    } catch (e) {
      setError(errorMessage(e, 'Could not show the preview.'));
    }
  }

  const hasFee = draft.feeAmount.trim() !== '';

  return (
    <div>
      <div className="divide-y divide-border">
        <FormSection title="About" body="Shown at the top of the form.">
          <div className="flex flex-col gap-5">
            <Field label="Description" htmlFor="f-description">
              <Textarea
                id="f-description"
                value={draft.description}
                onChange={(e) => change({ description: e.target.value })}
                placeholder="Dates, venue, rules and who to contact"
              />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Closes at" htmlFor="f-closes" hint="Leave empty to close it yourself.">
                <Input
                  id="f-closes"
                  type="datetime-local"
                  value={draft.closesAt}
                  onChange={(e) => change({ closesAt: e.target.value })}
                />
              </Field>
              <Field label="Player limit" htmlFor="f-max" hint="Closes the form once this many have signed up.">
                <Input
                  id="f-max"
                  inputMode="numeric"
                  value={draft.maxPlayers}
                  onChange={(e) => change({ maxPlayers: e.target.value })}
                  placeholder="No limit"
                />
              </Field>
            </div>
          </div>
        </FormSection>

        <FormSection title="Entry fee" body="Players get a QR code with the amount filled in.">
          <div className="flex flex-col gap-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Fee per player (₹)" htmlFor="f-fee" hint="Leave empty if entry is free.">
                <Input
                  id="f-fee"
                  inputMode="decimal"
                  value={draft.feeAmount}
                  onChange={(e) => change({ feeAmount: e.target.value })}
                  placeholder="Free"
                />
              </Field>
              <Field label="UPI ID" htmlFor="f-upi" hint="Where the money goes.">
                <Input
                  id="f-upi"
                  value={draft.upiId}
                  onChange={(e) => change({ upiId: e.target.value })}
                  placeholder="name@bank"
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                />
              </Field>
            </div>
            <Field
              label="Paid to"
              htmlFor="f-payee"
              hint="The name on the account, so players know they have it right."
            >
              <Input
                id="f-payee"
                value={draft.payeeName}
                onChange={(e) => change({ payeeName: e.target.value })}
                placeholder="Optional"
              />
            </Field>
            {hasFee && (
              <div className="divide-y divide-border border-y border-border">
                <QuestionRow label="UTR number" mode={draft.utrMode} onChange={(utrMode) => change({ utrMode })} />
                <QuestionRow
                  label="Payment screenshot"
                  mode={draft.screenshotMode}
                  onChange={(screenshotMode) => change({ screenshotMode })}
                />
              </div>
            )}
          </div>
        </FormSection>

        <FormSection title="Player details" body="You need a name and a number to list and reach each player.">
          <div className="divide-y divide-border border-y border-border">
            <QuestionRow label="Full name" />
            <QuestionRow label="Mobile number" />
            <QuestionRow label="Photo" mode={draft.photoMode} onChange={(photoMode) => change({ photoMode })} />
            <QuestionRow label="Playing role" mode={draft.roleMode} onChange={(roleMode) => change({ roleMode })} />
          </div>
          {draft.roleMode !== 'off' && (
            <Field
              label="Role choices, one per line"
              htmlFor="f-roles"
              hint="Leave empty to let players type their own."
              className="mt-5"
            >
              <Textarea
                id="f-roles"
                value={draft.roleOptions}
                onChange={(e) => change({ roleOptions: e.target.value })}
                placeholder={(roles.length > 0 ? roles : ['Attacker', 'Defender', 'All-rounder']).join('\n')}
              />
            </Field>
          )}
        </FormSection>

        <FormSection title="Your own questions" body="Anything else you need, like T-shirt size or date of birth.">
          <div className="flex flex-col gap-4">
            {draft.questions.map((question, index) => (
              <Card key={question.id} className="flex flex-col gap-5 p-4">
                <div className="grid gap-5 sm:grid-cols-[1fr_11rem]">
                  <Field label="Question" htmlFor={`${question.id}-label`}>
                    <Input
                      id={`${question.id}-label`}
                      value={question.label}
                      onChange={(e) => changeQuestion(question.id, { label: e.target.value })}
                      placeholder="T-shirt size"
                    />
                  </Field>
                  <Field label="Answer type" htmlFor={`${question.id}-type`}>
                    <Select
                      value={question.type}
                      onValueChange={(type) => changeQuestion(question.id, { type: type as CustomField['type'] })}
                    >
                      <SelectTrigger id={`${question.id}-type`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(TYPE_LABEL).map(([type, label]) => (
                          <SelectItem key={type} value={type}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
                {(question.type === 'select' || question.type === 'multiselect') && (
                  <Field label="Choices, one per line" htmlFor={`${question.id}-options`}>
                    <Textarea
                      id={`${question.id}-options`}
                      value={question.options}
                      onChange={(e) => changeQuestion(question.id, { options: e.target.value })}
                      placeholder={'S\nM\nL\nXL'}
                    />
                  </Field>
                )}
                <Field label="Help text" htmlFor={`${question.id}-help`}>
                  <Input
                    id={`${question.id}-help`}
                    value={question.helpText}
                    onChange={(e) => changeQuestion(question.id, { helpText: e.target.value })}
                    placeholder="Optional"
                  />
                </Field>
                <div className="flex items-center justify-between gap-2">
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
                    <Checkbox
                      checked={question.required}
                      onCheckedChange={(on) => changeQuestion(question.id, { required: on === true })}
                    />
                    Required
                  </label>
                  <div className="-mr-2 flex">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Move question up"
                      disabled={index === 0}
                      onClick={() => moveQuestion(index, -1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Move question down"
                      disabled={index === draft.questions.length - 1}
                      onClick={() => moveQuestion(index, 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      variant="destructive-quiet"
                      size="icon"
                      aria-label="Delete question"
                      onClick={() => change({ questions: draft.questions.filter((q) => q.id !== question.id) })}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
            {draft.questions.length < LIMITS.customFields && (
              <Button variant="secondary" className="self-start" onClick={addQuestion}>
                <Plus /> Add question
              </Button>
            )}
          </div>
        </FormSection>
      </div>

      {/* Follows the page once something changes, so saving is never a scroll away. */}
      <div
        className={cn(
          'flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border py-3',
          isDirty &&
            'sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 bg-background px-4 sm:-mx-6 sm:px-6 md:bottom-0 lg:mx-0 lg:px-0',
        )}
      >
        <p
          role="status"
          className={cn(
            'min-w-0 flex-1 leading-tight font-semibold',
            error ? 'text-destructive max-sm:basis-full' : !isDirty && 'font-normal text-muted-foreground',
          )}
        >
          {error ?? (saving ? 'Saving…' : isDirty ? 'Not saved yet' : 'All changes saved')}
        </p>
        <Button variant="secondary" onClick={openPreview}>
          <Eye /> Preview
        </Button>
        <Button onClick={() => void handleSave()} disabled={saving || !isDirty}>
          {saving ? 'Saving…' : 'Save form'}
        </Button>
      </div>

      <Dialog open={preview !== null} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Preview</DialogTitle>
            <DialogDescription>What players see. Nothing you type here is sent.</DialogDescription>
          </DialogHeader>
          {preview && <RegistrationForm form={{ ...preview, tournamentName: tournament.name }} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** One built-in question. Without `onChange` it is locked as required. */
function QuestionRow({
  label,
  mode,
  onChange,
}: {
  label: string;
  mode?: FieldMode;
  onChange?: (mode: FieldMode) => void;
}) {
  return (
    <div className="flex min-h-16 items-center justify-between gap-3 py-2 font-semibold">
      {label}
      {onChange ? (
        <Select value={mode} onValueChange={(next) => onChange(next as FieldMode)}>
          <SelectTrigger className="w-36 font-normal" aria-label={`${label} setting`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(MODE_LABEL).map(([key, text]) => (
              <SelectItem key={key} value={key}>
                {text}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <span className="inline-flex items-center gap-1.5 font-normal text-muted-foreground">
          <Lock className="size-4" aria-hidden /> Always required
        </span>
      )}
    </div>
  );
}
