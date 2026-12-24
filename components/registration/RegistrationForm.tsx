'use client';

import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { Copy, Download, ImagePlus, X } from 'lucide-react';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import { cleanSubmission, type AnswerInput, type CustomField, type FormConfig } from '@/convex/lib/registration';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { errorMessage } from '@/helpers/errors';
import { formatRupees } from '@/helpers/format';
import { compressImage } from '@/helpers/image';
import { buildUpiUri } from '@/helpers/upi';

export type RegistrationEntry = {
  name: string;
  phone: string;
  role?: string;
  utr?: string;
  answers: AnswerInput[];
  photo?: ArrayBuffer;
  screenshot?: ArrayBuffer;
};

type Draft = { name: string; phone: string; role: string; utr: string; answers: Record<string, string[]> };
const EMPTY_DRAFT: Draft = { name: '', phone: '', role: '', utr: '', answers: {} };

// 16px text stops iOS Safari from zooming in when a field is tapped.
const FIELD = 'h-12 text-base';

/**
 * Paying means switching to a UPI app, and phones often reload the page on the
 * way back. Keeping the typed answers for this tab means nobody has to start over.
 */
function loadDraft(key: string | undefined): Draft {
  try {
    const saved = key && sessionStorage.getItem(key);
    return saved ? { ...EMPTY_DRAFT, ...(JSON.parse(saved) as Partial<Draft>) } : EMPTY_DRAFT;
  } catch {
    return EMPTY_DRAFT;
  }
}

/** Drop saved picks the organizer has since removed. They'd be rejected, with no visible way to undo them. */
function stillOffered(values: string[] | undefined, options: string[] | undefined): string[] {
  return (values ?? []).filter((value) => !options?.length || options.includes(value));
}

function storeDraft(key: string | undefined, draft: Draft | null) {
  if (!key) return;
  try {
    if (draft) sessionStorage.setItem(key, JSON.stringify(draft));
    else sessionStorage.removeItem(key);
  } catch {
    // Storage can be blocked in private windows. The form still works without it.
  }
}

/** The sign-up form players fill in. Leave out `onSubmit` to show it as a preview. */
export function RegistrationForm({
  form,
  draftKey,
  closedReason,
  onStart,
  onSubmit,
}: {
  form: FormConfig & { tournamentName: string };
  draftKey?: string;
  closedReason?: string | null;
  onStart?: () => void;
  onSubmit?: (entry: RegistrationEntry) => Promise<void>;
}) {
  const [draft, setDraft] = useState(() => loadDraft(draftKey));
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [screenshot, setScreenshot] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [imagesLoading, setImagesLoading] = useState(0);

  const role = stillOffered([draft.role], form.roleField.options)[0] ?? '';
  const answerTo = (field: CustomField) => stillOffered(draft.answers[field.id], field.options);
  const trackImage = (isLoading: boolean) => setImagesLoading((count) => count + (isLoading ? 1 : -1));

  function change(patch: Partial<Draft>) {
    const next = { ...draft, ...patch };
    setDraft(next);
    storeDraft(draftKey, next);
    onStart?.();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!onSubmit || busy || imagesLoading > 0) return;
    setError(null);
    const fields = {
      name: draft.name,
      phone: draft.phone,
      role: role || undefined,
      utr: draft.utr || undefined,
      answers: form.customFields.map((field) => ({ fieldId: field.id, values: answerTo(field) })),
    };
    setBusy(true);
    try {
      cleanSubmission(form, { ...fields, hasPhoto: !!photo, hasScreenshot: !!screenshot });
      await onSubmit({
        ...fields,
        photo: form.photoMode === 'off' ? undefined : await photo?.arrayBuffer(),
        screenshot: needsScreenshot ? await screenshot?.arrayBuffer() : undefined,
      });
      storeDraft(draftKey, null);
    } catch (e) {
      setError(errorMessage(e, "Your registration didn't go through. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  }

  const { feeAmount, upiId } = form;
  const needsScreenshot = feeAmount !== undefined && form.screenshotMode !== 'off';
  const { mode: roleMode, options: roleOptions } = form.roleField;

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-5">
      <div>
        <div className="eyebrow">Player registration</div>
        <h1 className="display mt-1.5 text-3xl break-words">{form.tournamentName}</h1>
        {form.description && (
          <p className="mt-3 text-sm leading-relaxed break-words whitespace-pre-line text-muted-foreground">
            {form.description}
          </p>
        )}
        {form.closesAt !== undefined && (
          <p className="mt-3 text-sm font-semibold">
            Closes {new Date(form.closesAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
          </p>
        )}
      </div>

      {closedReason && (
        <p role="alert" className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
          {closedReason} {feeAmount !== undefined && 'If you have already paid, contact the organizer.'}
        </p>
      )}

      <Section title="Your details">
        <Field id="r-name" label="Full name" required>
          <Input
            id="r-name"
            className={FIELD}
            value={draft.name}
            onChange={(e) => change({ name: e.target.value })}
            autoComplete="name"
          />
        </Field>
        <Field id="r-phone" label="Mobile number" required>
          <Input
            id="r-phone"
            className={FIELD}
            type="tel"
            value={draft.phone}
            onChange={(e) => change({ phone: e.target.value })}
            autoComplete="tel"
            placeholder="98765 43210"
          />
        </Field>
        {roleMode !== 'off' && (
          <Field id="r-role" label="Playing role" required={roleMode === 'required'}>
            {roleOptions.length > 0 ? (
              <Dropdown
                id="r-role"
                value={role}
                options={roleOptions}
                required={roleMode === 'required'}
                onChange={(role) => change({ role })}
              />
            ) : (
              <Input
                id="r-role"
                className={FIELD}
                value={draft.role}
                onChange={(e) => change({ role: e.target.value })}
                placeholder="All-rounder"
              />
            )}
          </Field>
        )}
        {form.photoMode !== 'off' && (
          <Field id="r-photo" label="Your photo" required={form.photoMode === 'required'}>
            <ImagePicker id="r-photo" image={photo} onChange={setPhoto} onStart={onStart} onLoading={trackImage} />
          </Field>
        )}
        {form.customFields.map((field) => (
          <CustomQuestion
            key={field.id}
            field={field}
            values={answerTo(field)}
            onChange={(values) => change({ answers: { ...draft.answers, [field.id]: values } })}
          />
        ))}
      </Section>

      {feeAmount !== undefined && upiId && (
        <Section title="Entry fee">
          <Payment amount={feeAmount} upiId={upiId} payeeName={form.payeeName} tournamentName={form.tournamentName} />
          {form.utrMode !== 'off' && (
            <Field
              id="r-utr"
              label="UTR number"
              required={form.utrMode === 'required'}
              help="The 12-digit number in your UPI app's payment details. It may be called UPI transaction ID or reference number."
            >
              <Input
                id="r-utr"
                className={`${FIELD} mono`}
                inputMode="numeric"
                value={draft.utr}
                onChange={(e) => change({ utr: e.target.value })}
                placeholder="123456789012"
              />
            </Field>
          )}
          {needsScreenshot && (
            <Field id="r-screenshot" label="Payment screenshot" required={form.screenshotMode === 'required'}>
              <ImagePicker
                id="r-screenshot"
                image={screenshot}
                onChange={setScreenshot}
                onStart={onStart}
                onLoading={trackImage}
              />
            </Field>
          )}
        </Section>
      )}

      {error && (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={busy || imagesLoading > 0 || !onSubmit || !!closedReason}>
        {busy
          ? 'Submitting…'
          : imagesLoading > 0
            ? 'Preparing image…'
            : onSubmit
              ? 'Submit registration'
              : 'Submit is off in preview'}
      </Button>
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <h2 className="text-[15px] font-extrabold">{title}</h2>
      {children}
    </section>
  );
}

function Field({
  id,
  label,
  required,
  help,
  children,
}: {
  id: string;
  label: string;
  required: boolean;
  help?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <Label htmlFor={id} className="text-sm tracking-normal text-foreground normal-case">
        <span className="min-w-0 break-words">{label}</span>
        {!required && <span className="font-normal text-muted-foreground">(optional)</span>}
      </Label>
      {children}
      {help && <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{help}</p>}
    </div>
  );
}

function Dropdown({
  id,
  value,
  options,
  required,
  onChange,
}: {
  id: string;
  value: string;
  options: string[];
  required: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex gap-2">
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="text-base data-[size=default]:h-12">
          <SelectValue placeholder="Choose one" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option} className="py-2.5 text-base">
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!required && value && (
        <Button type="button" variant="ghost" className="h-12" onClick={() => onChange('')}>
          Clear
        </Button>
      )}
    </div>
  );
}

function CustomQuestion({
  field,
  values,
  onChange,
}: {
  field: CustomField;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const id = `r-${field.id}`;
  const value = values[0] ?? '';

  if (field.type === 'checkbox') {
    return (
      <div>
        <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-sm">
          <Checkbox
            id={id}
            className="rounded-[5px]"
            checked={value !== ''}
            onCheckedChange={(on) => onChange(on === true ? ['yes'] : [])}
          />
          <span className="min-w-0 pt-px font-semibold break-words">
            {field.label}
            {!field.required && <span className="font-normal text-muted-foreground"> (optional)</span>}
          </span>
        </label>
        {field.helpText && <p className="mt-1.5 text-xs text-muted-foreground">{field.helpText}</p>}
      </div>
    );
  }

  if (field.type === 'multiselect') {
    return (
      <fieldset>
        <legend className="mb-2 text-sm font-semibold break-words">
          {field.label}
          {!field.required && <span className="font-normal text-muted-foreground"> (optional)</span>}
        </legend>
        <div className="flex flex-col gap-1">
          {field.options?.map((option) => (
            <label key={option} className="flex cursor-pointer items-center gap-3 py-1.5 text-sm">
              <Checkbox
                className="rounded-[5px]"
                checked={values.includes(option)}
                onCheckedChange={(on) =>
                  onChange(on === true ? [...values, option] : values.filter((picked) => picked !== option))
                }
              />
              <span className="min-w-0 break-words">{option}</span>
            </label>
          ))}
        </div>
        {field.helpText && <p className="mt-1.5 text-xs text-muted-foreground">{field.helpText}</p>}
      </fieldset>
    );
  }

  const set = (next: string) => onChange(next ? [next] : []);
  return (
    <Field id={id} label={field.label} required={field.required} help={field.helpText}>
      {field.type === 'select' ? (
        <Dropdown id={id} value={value} options={field.options ?? []} required={field.required} onChange={set} />
      ) : field.type === 'textarea' ? (
        <Textarea id={id} className="text-base" value={value} onChange={(e) => set(e.target.value)} />
      ) : (
        <Input
          id={id}
          className={FIELD}
          type={field.type === 'date' ? 'date' : 'text'}
          inputMode={field.type === 'number' ? 'decimal' : undefined}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      )}
    </Field>
  );
}

function ImagePicker({
  id,
  image,
  onChange,
  onStart,
  onLoading,
}: {
  id: string;
  image: Blob | null;
  onChange: (image: Blob | null) => void;
  onStart?: () => void;
  // Submitting mid-load would quietly leave the image out, so the form waits for it.
  onLoading: (isLoading: boolean) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    onStart?.();
    setBusy(true);
    setFailed(false);
    onLoading(true);
    try {
      const compressed = await compressImage(file);
      onChange(compressed);
      setPreview(URL.createObjectURL(compressed));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
      onLoading(false);
    }
  }

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  if (image && preview) {
    return (
      <div className="flex items-center gap-3">
        <img src={preview} alt="" className="size-20 rounded-xl border border-border bg-surface-2 object-cover" />
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            onChange(null);
            setPreview(null);
          }}
        >
          <X className="size-4" /> Remove
        </Button>
      </div>
    );
  }
  return (
    <>
      <label className="flex h-20 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-input bg-surface-2 text-sm font-semibold text-muted-foreground transition-colors focus-within:border-accent hover:text-foreground">
        <ImagePlus className="size-4" /> {busy ? 'Preparing image…' : 'Choose image'}
        <input
          id={id}
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </label>
      {failed && (
        <p role="alert" className="mt-1.5 text-sm text-destructive">
          That image couldn&apos;t be opened. Try a JPG or PNG.
        </p>
      )}
    </>
  );
}

function Payment({
  amount,
  upiId,
  payeeName,
  tournamentName,
}: {
  amount: number;
  upiId: string;
  payeeName?: string;
  tournamentName: string;
}) {
  const uri = buildUpiUri({ upiId, payeeName: payeeName ?? tournamentName, amount, note: `${tournamentName} entry` });
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void QRCode.toDataURL(uri, { width: 640, margin: 3 }).then((url) => current && setQr(url));
    return () => {
      current = false;
    };
  }, [uri]);

  async function copyUpiId() {
    try {
      await navigator.clipboard.writeText(upiId);
      toast.success('UPI ID copied');
    } catch {
      toast.error("Couldn't copy. Press and hold the UPI ID to copy it.");
    }
  }

  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-surface-2 p-4 text-center">
      <div>
        <div className="mono text-3xl font-extrabold text-accent">{formatRupees(amount)}</div>
        {payeeName && <div className="mt-1 text-sm break-words text-muted-foreground">to {payeeName}</div>}
      </div>
      {qr ? (
        <img src={qr} alt={`UPI QR code to pay ${upiId}`} className="size-52 rounded-xl" />
      ) : (
        <div className="size-52 rounded-xl bg-surface" />
      )}
      <div className="mono text-sm break-all select-all">{upiId}</div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" variant="secondary" onClick={() => void copyUpiId()}>
          <Copy className="size-4" /> Copy UPI ID
        </Button>
        {qr && (
          <Button asChild variant="secondary">
            <a href={qr} download="upi-qr.png">
              <Download className="size-4" /> Save QR
            </a>
          </Button>
        )}
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        On this phone? Copy the UPI ID and pay it from your UPI app. Then come back here to finish registering.
      </p>
    </div>
  );
}
