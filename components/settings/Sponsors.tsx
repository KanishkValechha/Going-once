'use client';

import { useState, type FormEvent } from 'react';
import { useAction, useMutation } from 'convex/react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import { useTournament } from '@/components/shell/TournamentContext';
import { SponsorBoard } from '@/components/sponsors/SponsorBoard';
import { useSponsors, useSponsorsLoaded, type Sponsor } from '@/components/sponsors/SponsorsProvider';
import { PhotoField, type PickedPhoto } from '@/components/squads/PhotoField';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useConfirm } from '@/components/ui/confirm';
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { MAX_SPONSORS, SPONSOR_NAME_LENGTH } from '@/convex/lib/sponsors';
import { attempt } from '@/helpers/errors';
import { prepareLogo } from '@/helpers/logo';
import { useEdits } from '@/helpers/useEdits';
import { cn } from '@/lib/utils';
import type { Id } from '@/types';

/** A place for the title sponsor and places for the others. An empty one is the button that fills it. */
export function Sponsors() {
  const sponsors = useSponsors();
  const loaded = useSponsorsLoaded();
  /** The sponsor being changed, or which kind is being added. */
  const [open, setOpen] = useState<Id<'sponsors'> | 'title' | 'other' | null>(null);
  const openSponsor = sponsors.find((s) => s._id === open);
  const isAdding = open === 'title' || open === 'other';
  const title = sponsors.find((s) => s.isTitle);
  const others = sponsors.filter((s) => !s.isTitle);
  const hasRoom = sponsors.length < MAX_SPONSORS;

  return (
    <div className={cn('flex flex-col gap-6', !loaded && 'invisible')}>
      {(title || hasRoom) && (
        <div>
          <h3 className="mb-2 font-semibold">Title sponsor</h3>
          {title ? (
            <SponsorTile sponsor={title} onOpen={() => setOpen(title._id)} className="h-32" />
          ) : (
            <AddTile label="Add title sponsor" onClick={() => setOpen('title')} className="h-24" />
          )}
        </div>
      )}
      <div>
        <h3 className="mb-2 font-semibold">{title ? 'Other sponsors' : 'Sponsors'}</h3>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {others.map((sponsor) => (
            <li key={sponsor._id}>
              <SponsorTile sponsor={sponsor} onOpen={() => setOpen(sponsor._id)} className="h-24" />
            </li>
          ))}
          {hasRoom && (
            <li>
              <AddTile label="Add sponsor" onClick={() => setOpen('other')} className="h-24" />
            </li>
          )}
        </ul>
        {!hasRoom && <p className="mt-3 text-muted-foreground">There is room for {MAX_SPONSORS} sponsors.</p>}
      </div>
      {/* Closes by itself when the sponsor is removed, here or by somebody else. */}
      <FormDialog open={isAdding || !!openSponsor} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent>
          {(isAdding || openSponsor) && (
            <SponsorForm sponsor={openSponsor} addAsTitle={open === 'title'} onClose={() => setOpen(null)} />
          )}
        </DialogContent>
      </FormDialog>
    </div>
  );
}

function SponsorTile({ sponsor, onOpen, className }: { sponsor: Sponsor; onOpen: () => void; className: string }) {
  return (
    <button type="button" onClick={onOpen} aria-label={`Change ${sponsor.name}`} className="block w-full rounded-xl">
      <SponsorBoard sponsor={sponsor} className={cn('rounded-xl border border-border', className)} />
    </button>
  );
}

function AddTile({ label, onClick, className }: { label: string; onClick: () => void; className: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-input px-3 font-semibold text-court transition-colors hover:bg-court-tint',
        className,
      )}
    >
      <Plus className="size-5 shrink-0" /> {label}
    </button>
  );
}

function SponsorForm({
  sponsor,
  addAsTitle,
  onClose,
}: {
  /** Left out for a new one. */
  sponsor?: Sponsor;
  addAsTitle: boolean;
  onClose: () => void;
}) {
  const { id } = useTournament();
  const save = useAction(api.sponsors.save);
  const remove = useMutation(api.sponsors.remove);
  const confirm = useConfirm();
  const { form, set, changed, resolve, send } = useEdits(
    { name: sponsor?.name ?? '', isTitle: sponsor?.isTitle ?? addAsTitle },
    { name: ['Name', (v) => v], isTitle: ['Title sponsor', (v) => (v ? 'yes' : 'no')] },
  );
  const [logo, setLogo] = useState<(PickedPhoto & { color: string; ratio: number }) | null>(null);
  const otherTitle = useSponsors().find((s) => s.isTitle && s._id !== sponsor?._id);
  const [busy, setBusy] = useState<'logo' | 'saving' | 'removing' | null>(null);
  const newLabel = addAsTitle ? 'Add title sponsor' : 'Add sponsor';
  const isChanged = Object.keys(changed).length > 0 || logo !== null;

  async function pick(photo: PickedPhoto | null) {
    if (!photo) return;
    URL.revokeObjectURL(photo.previewUrl);
    setBusy('logo');
    try {
      const { file, ...look } = await prepareLogo(photo.file);
      setLogo({ file, ...look, previewUrl: URL.createObjectURL(file) });
    } catch {
      toast.error('That file didn’t open as a picture. Try a JPG or PNG, or a screenshot of the logo.');
    }
    setBusy(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const sheet = e.currentTarget;
    const edits = await resolve(confirm);
    if (!edits) return;
    setBusy('saving');
    const picked = logo && { bytes: await logo.file.arrayBuffer(), color: logo.color, ratio: logo.ratio };
    const fields = sponsor ? edits.changed : edits.form;
    const ok = await send(edits.changed, () =>
      attempt(
        () => save({ tournamentId: id, sponsorId: sponsor?._id, ...fields, logo: picked ?? undefined }),
        'Could not save the sponsor. Try again.',
      ),
    );
    setBusy(null);
    // Closed early, there may be another sponsor open by now.
    if (ok && sheet.isConnected) onClose();
  }

  async function removeSponsor() {
    if (!sponsor) return;
    const sure = await confirm({
      title: `Remove ${sponsor.name}?`,
      body: 'Their name and logo go from the live page and every new picture.',
      action: 'Remove sponsor',
      destructive: true,
    });
    if (!sure) return;
    setBusy('removing');
    await attempt(() => remove({ sponsorId: sponsor._id }), `Could not remove ${sponsor.name}`);
    setBusy(null);
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      data-unsaved={busy === 'logo' || (isChanged && !busy)}
      className="flex flex-col gap-5"
      aria-label={sponsor ? sponsor.name : 'New sponsor'}
    >
      <DialogHeader>
        <DialogTitle>{sponsor?.name ?? newLabel}</DialogTitle>
        <DialogDescription className="sr-only">Their name and logo.</DialogDescription>
      </DialogHeader>
      <fieldset disabled={!!busy} className="flex min-w-0 flex-col gap-5">
        <Field label="Sponsor’s name" htmlFor="sponsor-name">
          <Input
            id="sponsor-name"
            autoComplete="off"
            autoCapitalize="words"
            maxLength={SPONSOR_NAME_LENGTH}
            value={form.name}
            onChange={(e) => set({ name: e.target.value })}
          />
        </Field>
        <Field
          label="Logo"
          hint={
            logo || sponsor?.logoUrl
              ? undefined
              : 'Any picture works, even a photo of a visiting card. Until you have one, we show the name.'
          }
        >
          <PhotoField
            noun="logo"
            currentUrl={sponsor?.logoUrl ?? null}
            picked={logo}
            onPick={(photo) => void pick(photo)}
            fallback={null}
            preview={
              <SponsorBoard
                sponsor={{
                  name: form.name,
                  isTitle: false,
                  logoUrl: logo?.previewUrl ?? sponsor?.logoUrl ?? null,
                  logoColor: logo?.color ?? sponsor?.logoColor,
                }}
                className="h-20 w-36 rounded-lg border border-border"
              />
            }
          />
        </Field>
        <div>
          <label className="flex min-h-11 items-center gap-3 font-semibold">
            <Checkbox checked={form.isTitle} onCheckedChange={(checked) => set({ isTitle: checked === true })} />
            Title sponsor
          </label>
          {form.isTitle && otherTitle && (
            <p className="text-[0.9375rem] text-muted-foreground">
              Takes the place of {otherTitle.name}, who stays as a sponsor.
            </p>
          )}
        </div>
      </fieldset>
      {sponsor && (
        <Button
          variant="destructive-quiet"
          disabled={!!busy}
          onClick={() => void removeSponsor()}
          className="-ml-4 self-start"
        >
          <Trash2 /> {busy === 'removing' ? 'Removing…' : 'Remove sponsor'}
        </Button>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary" disabled={!!busy}>
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={!!busy || !form.name.trim() || !isChanged}>
          {busy === 'saving' ? 'Saving…' : 'Save sponsor'}
        </Button>
      </DialogFooter>
    </form>
  );
}
