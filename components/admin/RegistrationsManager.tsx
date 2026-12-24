'use client';

import { useState } from 'react';
import { useMutation, usePaginatedQuery, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { Check, ClipboardList, Copy, ExternalLink, Phone, RefreshCw, RotateCcw, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import type { Doc } from '@/convex/_generated/dataModel';
import type { Id } from '@/types';
import { RegistrationFormBuilder } from '@/components/admin/RegistrationFormBuilder';
import { EmptyHint } from '@/components/admin/TeamsManager';
import { AvatarImage } from '@/components/ui/avatar-image';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { errorMessage } from '@/helpers/errors';
import { formatRupees } from '@/helpers/format';
import { buildRegisterUrl } from '@/helpers/live';
import { useNow } from '@/helpers/useNow';
import { cn } from '@/lib/utils';

type Status = Doc<'registrations'>['status'];
type Registration = FunctionReturnType<typeof api.registrations.list>['page'][number];
type View = Status | 'form';

const EMPTY: Record<Status, string> = {
  pending: 'Nobody is waiting for approval.',
  approved: 'Nobody has been approved yet.',
  rejected: 'No rejected registrations.',
};

/** Registrations tab: share the sign-up link, review who applied, and edit the form. */
export function RegistrationsManager({ tournamentId }: { tournamentId: Id<'tournaments'> }) {
  const form = useQuery(api.registrationForms.get, { tournamentId });
  const tournament = useQuery(api.tournaments.get, { tournamentId });
  const create = useMutation(api.registrationForms.create);
  const [view, setView] = useState<View>('pending');

  if (form === undefined || !tournament) return <Spinner />;
  if (form === null) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-input bg-surface px-6 py-14 text-center">
        <ClipboardList className="size-8 text-accent" />
        <div>
          <h2 className="display text-2xl">Let players sign themselves up</h2>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            Share one link. Players fill in their details and pay the entry fee, and you approve who joins the auction
            pool.
          </p>
        </div>
        <Button
          onClick={() => {
            setView('form');
            create({ tournamentId }).catch((e) => toast.error(errorMessage(e, 'Could not create the form')));
          }}
        >
          Set up registration form
        </Button>
      </div>
    );
  }

  const views: { key: View; label: string }[] = [
    { key: 'pending', label: `Pending (${form.pendingCount})` },
    { key: 'approved', label: `Approved (${form.approvedCount})` },
    { key: 'rejected', label: 'Rejected' },
    { key: 'form', label: 'Edit form' },
  ];

  return (
    <div className="flex flex-col gap-5">
      <ShareCard form={form} isTournamentOver={tournament.status === 'completed'} />

      <div className="flex flex-wrap gap-2">
        {views.map((v) => (
          <button
            key={v.key}
            onClick={() => setView(v.key)}
            aria-pressed={view === v.key}
            className={cn(
              'rounded-[9px] px-3.5 py-2 text-[12.5px] font-bold transition-colors',
              view === v.key
                ? 'bg-foreground text-background'
                : 'border border-border bg-surface text-muted-foreground hover:text-foreground',
            )}
          >
            {v.label}
          </button>
        ))}
      </div>

      {/* Kept mounted so checking the queue doesn't throw away unsaved form edits. */}
      <div hidden={view !== 'form'}>
        <RegistrationFormBuilder key={form._id} form={form} tournamentName={tournament.name} />
      </div>
      {view !== 'form' && <RegistrationList key={view} tournamentId={tournamentId} status={view} />}
    </div>
  );
}

function ShareCard({ form, isTournamentOver }: { form: Doc<'registrationForms'>; isTournamentOver: boolean }) {
  const setOpen = useMutation(api.registrationForms.setOpen);
  const regenerate = useMutation(api.registrationForms.regenerateToken);
  const now = useNow();
  const url = buildRegisterUrl(form.token);
  const { tournamentId } = form;

  const signedUp = form.pendingCount + form.approvedCount;
  const problem = isTournamentOver
    ? 'This tournament is completed, so the form is closed.'
    : !form.isOpen
      ? 'The link shows "Registration is closed" until you turn this on.'
      : form.closesAt !== undefined && form.closesAt < now
        ? 'The closing time has passed. Change it under Edit form to accept more players.'
        : form.maxPlayers !== undefined && signedUp >= form.maxPlayers
          ? 'All spots are taken. Raise the player limit under Edit form to accept more.'
          : null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Registration link copied');
    } catch {
      toast.error('Could not copy the link');
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="text-[15px] font-extrabold">Registration link</div>
          <Badge variant={problem ? 'neutral' : 'positive'}>{problem ? 'Closed' : 'Open'}</Badge>
          <span className="text-xs text-muted-foreground">
            {signedUp}
            {form.maxPlayers !== undefined && ` of ${form.maxPlayers}`} signed up
          </span>
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
          Accept registrations
          <Switch
            checked={form.isOpen}
            onCheckedChange={(isOpen) => {
              setOpen({ tournamentId, isOpen }).catch((e) => toast.error(errorMessage(e, 'Could not update the form')));
            }}
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input readOnly value={url} aria-label="Registration link" className="min-w-48 flex-1 font-mono text-xs" />
        <Button onClick={() => void copy()}>
          <Copy className="size-4" /> Copy
        </Button>
        <Button asChild variant="secondary" size="icon">
          <a href={url} target="_blank" rel="noreferrer" aria-label="Open the registration page">
            <ExternalLink className="size-4" />
          </a>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Replace the link"
          title="Replace the link"
          onClick={() => {
            if (!confirm('Replace the link? The one you already shared will stop working.')) return;
            regenerate({ tournamentId })
              .then(() => toast.success('Link replaced'))
              .catch((e) => toast.error(errorMessage(e, 'Could not replace the link')));
          }}
        >
          <RefreshCw className="size-4" />
        </Button>
      </div>
      {problem && <p className="text-xs text-muted-foreground">{problem}</p>}
    </div>
  );
}

function RegistrationList({ tournamentId, status }: { tournamentId: Id<'tournaments'>; status: Status }) {
  const {
    results,
    status: loading,
    loadMore,
  } = usePaginatedQuery(api.registrations.list, { tournamentId, status }, { initialNumItems: 30 });

  if (loading === 'LoadingFirstPage') return <Spinner />;
  if (results.length === 0 && loading === 'Exhausted') return <EmptyHint label={EMPTY[status]} />;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {results.map((registration) => (
          <RegistrationCard key={registration._id} registration={registration} />
        ))}
      </div>
      {loading !== 'Exhausted' && (
        <Button
          variant="secondary"
          className="self-center"
          disabled={loading === 'LoadingMore'}
          onClick={() => loadMore(30)}
        >
          Show more
        </Button>
      )}
    </div>
  );
}

function RegistrationCard({ registration: r }: { registration: Registration }) {
  const approve = useMutation(api.registrations.approve);
  const reject = useMutation(api.registrations.reject);
  const remove = useMutation(api.registrations.remove);
  const [busy, setBusy] = useState(false);

  async function run(change: () => Promise<null>, done: string) {
    setBusy(true);
    try {
      await change();
      toast.success(done);
    } catch (e) {
      toast.error(errorMessage(e, 'Something went wrong. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  async function copyUtr() {
    try {
      await navigator.clipboard.writeText(r.utr ?? '');
      toast.success('UTR copied');
    } catch {
      toast.error('Could not copy the UTR');
    }
  }

  const args = { registrationId: r._id };
  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <AvatarImage src={r.photoUrl} name={r.name} className="mono size-14 rounded-xl text-lg font-extrabold" />
        <div className="min-w-0 flex-1">
          <h3 className="font-bold break-words">{r.name}</h3>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {r.role && <span className="break-words">{r.role}</span>}
            <a href={`tel:+91${r.phone}`} className="mono inline-flex items-center gap-1 hover:text-foreground">
              <Phone className="size-3" /> {r.phone}
            </a>
          </div>
          <div className="mt-1 text-[11.5px] text-muted-foreground/80">
            {new Date(r._creationTime).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
          </div>
        </div>
      </div>

      {(r.feeAmount !== undefined || r.utr) && (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-2 p-3">
          {r.screenshotUrl && (
            <a href={r.screenshotUrl} target="_blank" rel="noreferrer" className="shrink-0">
              <img
                src={r.screenshotUrl}
                alt={`Payment screenshot from ${r.name}`}
                className="h-16 w-12 rounded-md border border-border object-cover"
              />
            </a>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs text-muted-foreground">
              {r.feeAmount !== undefined && `${formatRupees(r.feeAmount)} entry fee · `}UTR
            </div>
            {r.utr ? (
              <div className="mono text-sm font-bold break-all">{r.utr}</div>
            ) : (
              <div className="text-sm font-semibold text-warning">
                {r.screenshotUrl ? 'Not given, check the screenshot' : 'No payment proof given'}
              </div>
            )}
          </div>
          {r.utr && (
            <Button variant="ghost" size="icon" aria-label="Copy UTR" onClick={() => void copyUtr()}>
              <Copy className="size-4" />
            </Button>
          )}
        </div>
      )}

      {r.answers.length > 0 && (
        <dl className="flex flex-col gap-2.5 text-sm">
          {r.answers.map((answer) => (
            <div key={answer.fieldId}>
              <dt className="text-xs break-words text-muted-foreground">{answer.label}</dt>
              <dd className="break-words whitespace-pre-line">{answer.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {r.status === 'pending' && (
        <div className="flex gap-2">
          <Button
            className="flex-1"
            disabled={busy}
            onClick={() => void run(() => approve(args), `${r.name} added to the player pool`)}
          >
            <Check className="size-4" /> Approve
          </Button>
          <Button
            variant="secondary"
            className="flex-1"
            disabled={busy}
            onClick={() => void run(() => reject(args), `${r.name} rejected`)}
          >
            <X className="size-4" /> Reject
          </Button>
        </div>
      )}
      {r.status === 'rejected' && (
        <div className="flex gap-2">
          <Button
            variant="secondary"
            className="flex-1"
            disabled={busy}
            onClick={() => void run(() => approve(args), `${r.name} added to the player pool`)}
          >
            <RotateCcw className="size-4" /> Approve after all
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => {
              if (confirm(`Permanently delete ${r.name}'s registration, photo and screenshot?`)) {
                void run(() => remove(args), 'Registration deleted');
              }
            }}
          >
            <Trash2 className="size-4" /> Delete
          </Button>
        </div>
      )}
    </article>
  );
}
