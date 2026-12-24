'use client';

import { ReactNode, useEffect, useState } from 'react';
import { useMutation } from 'convex/react';
import { ArrowDown, ArrowUp, Eye, Lock, Plus, Trash2 } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import type { Doc } from '@/convex/_generated/dataModel';
import { cleanConfig, LIMITS, type CustomField, type FieldMode, type FormConfig } from '@/convex/lib/registration';
import { RegistrationForm } from '@/components/registration/RegistrationForm';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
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
const MODE_LABEL: Record<FieldMode, string> = { required: 'Required', optional: 'Optional', off: "Don't ask" };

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
    questions: form.customFields.map((field) => ({
      ...field,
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

/** Lets organizers choose what the sign-up form asks and how the entry fee is paid. */
export function RegistrationFormBuilder({
  form,
  tournamentName,
}: {
  form: Doc<'registrationForms'>;
  tournamentName: string;
}) {
  const save = useMutation(api.registrationForms.save);
  const [draft, setDraft] = useState(() => toDraft(form));
  const [isDirty, setIsDirty] = useState(false);
  const savedConfig = JSON.stringify(toDraft(form));
  const [syncedConfig, setSyncedConfig] = useState(savedConfig);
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
    setDraft((current) => ({ ...current, ...patch }));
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
    setSaving(true);
    // Cleared up front so an edit made while saving still counts as unsaved.
    setIsDirty(false);
    setError(null);
    try {
      await save({ tournamentId: form.tournamentId, config: toConfig(draft) });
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
    <div className="flex flex-col gap-5">
      <Panel title="About">
        <div>
          <Label htmlFor="f-description">Description (optional)</Label>
          <Textarea
            id="f-description"
            value={draft.description}
            onChange={(e) => change({ description: e.target.value })}
            placeholder="Dates, venue, rules, and who to contact"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="f-closes">Closes at (optional)</Label>
            <Input
              id="f-closes"
              type="datetime-local"
              value={draft.closesAt}
              onChange={(e) => change({ closesAt: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="f-max">Player limit (optional)</Label>
            <Input
              id="f-max"
              inputMode="numeric"
              value={draft.maxPlayers}
              onChange={(e) => change({ maxPlayers: e.target.value })}
              placeholder="No limit"
            />
          </div>
        </div>
      </Panel>

      <Panel
        title="Entry fee"
        detail="Leave the fee empty if entry is free. Players see a QR code with the amount filled in."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="f-fee">Fee per player (₹)</Label>
            <Input
              id="f-fee"
              inputMode="decimal"
              value={draft.feeAmount}
              onChange={(e) => change({ feeAmount: e.target.value })}
              placeholder="Free"
            />
          </div>
          <div>
            <Label htmlFor="f-upi">UPI ID</Label>
            <Input
              id="f-upi"
              value={draft.upiId}
              onChange={(e) => change({ upiId: e.target.value })}
              placeholder="name@bank"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>
          <div>
            <Label htmlFor="f-payee">Paid to (optional)</Label>
            <Input
              id="f-payee"
              value={draft.payeeName}
              onChange={(e) => change({ payeeName: e.target.value })}
              placeholder="Name on the account"
            />
          </div>
        </div>
      </Panel>

      <Panel title="Standard questions" detail="Locked questions are needed to list and contact each player.">
        <div className="flex flex-col divide-y divide-border">
          <QuestionRow label="Full name" />
          <QuestionRow label="Mobile number" />
          <QuestionRow label="Photo" mode={draft.photoMode} onChange={(photoMode) => change({ photoMode })} />
          <QuestionRow label="Playing role" mode={draft.roleMode} onChange={(roleMode) => change({ roleMode })} />
          {draft.roleMode !== 'off' && (
            <div className="py-3">
              <Label htmlFor="f-roles">Role choices (one per line)</Label>
              <Textarea
                id="f-roles"
                value={draft.roleOptions}
                onChange={(e) => change({ roleOptions: e.target.value })}
                placeholder={'Batter\nBowler\nAll-rounder'}
              />
              <p className="mt-1.5 text-xs text-muted-foreground">Leave empty to let players type their own.</p>
            </div>
          )}
          {hasFee && (
            <QuestionRow label="UTR number" mode={draft.utrMode} onChange={(utrMode) => change({ utrMode })} />
          )}
          {hasFee && (
            <QuestionRow
              label="Payment screenshot"
              mode={draft.screenshotMode}
              onChange={(screenshotMode) => change({ screenshotMode })}
            />
          )}
        </div>
      </Panel>

      <Panel title="Your own questions" detail="Ask for anything else you need, like T-shirt size or date of birth.">
        {draft.questions.map((question, index) => (
          <div key={question.id} className="flex flex-col gap-4 rounded-xl border border-border bg-background/40 p-4">
            <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
              <div>
                <Label htmlFor={`${question.id}-label`}>Question</Label>
                <Input
                  id={`${question.id}-label`}
                  value={question.label}
                  onChange={(e) => changeQuestion(question.id, { label: e.target.value })}
                  placeholder="T-shirt size"
                />
              </div>
              <div>
                <Label htmlFor={`${question.id}-type`}>Answer type</Label>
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
              </div>
            </div>
            {(question.type === 'select' || question.type === 'multiselect') && (
              <div>
                <Label htmlFor={`${question.id}-options`}>Choices (one per line)</Label>
                <Textarea
                  id={`${question.id}-options`}
                  value={question.options}
                  onChange={(e) => changeQuestion(question.id, { options: e.target.value })}
                  placeholder={'S\nM\nL\nXL'}
                />
              </div>
            )}
            <div>
              <Label htmlFor={`${question.id}-help`}>Help text (optional)</Label>
              <Input
                id={`${question.id}-help`}
                value={question.helpText}
                onChange={(e) => changeQuestion(question.id, { helpText: e.target.value })}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
                <Switch
                  checked={question.required}
                  onCheckedChange={(required) => changeQuestion(question.id, { required })}
                />
                Required
              </label>
              <div className="flex">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Move question up"
                  disabled={index === 0}
                  onClick={() => moveQuestion(index, -1)}
                >
                  <ArrowUp className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Move question down"
                  disabled={index === draft.questions.length - 1}
                  onClick={() => moveQuestion(index, 1)}
                >
                  <ArrowDown className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Delete question"
                  onClick={() => change({ questions: draft.questions.filter((q) => q.id !== question.id) })}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        ))}
        <Button
          variant="secondary"
          className="self-start"
          disabled={draft.questions.length >= LIMITS.customFields}
          onClick={addQuestion}
        >
          <Plus className="size-4" /> Add question
        </Button>
      </Panel>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-border bg-surface/95 p-3 backdrop-blur">
        {/* Shown here because a toast would cover these buttons. */}
        <p
          role="status"
          className={cn(
            'w-full pl-2 text-sm sm:w-auto sm:flex-1',
            error ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {error ?? (saving ? 'Saving…' : isDirty ? 'Unsaved changes' : 'All changes saved')}
        </p>
        <Button variant="secondary" onClick={openPreview}>
          <Eye className="size-4" /> Preview
        </Button>
        <Button onClick={() => void handleSave()} disabled={saving || !isDirty}>
          {saving ? 'Saving…' : 'Save form'}
        </Button>
      </div>

      <Dialog open={preview !== null} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>Preview</DialogTitle>
          </DialogHeader>
          {preview && <RegistrationForm form={{ ...preview, tournamentName }} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Panel({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div>
        <h3 className="text-[15px] font-extrabold">{title}</h3>
        {detail && <p className="mt-1 text-[13px] text-muted-foreground">{detail}</p>}
      </div>
      {children}
    </section>
  );
}

/** One standard question. Without `onChange` it is locked as required. */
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
    <div className="flex min-h-14 items-center justify-between gap-3 py-2 text-sm font-semibold">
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
        <span className="inline-flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
          <Lock className="size-3" /> Always required
        </span>
      )}
    </div>
  );
}
