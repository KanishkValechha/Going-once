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
import { cn } from '@/lib/utils';

/** A place for the title sponsor and places for the others. An empty one is the button that fills it. */
export function Sponsors() {
  const sponsors = useSponsors();
  const loaded = useSponsorsLoaded();
  /** The sponsor being changed, or which kind is being added. */
  const [open, setOpen] = useState<Sponsor | 'title' | 'other' | null>(null);
  const title = sponsors.find((s) => s.isTitle);
  const others = sponsors.filter((s) => !s.isTitle);
  const hasRoom = sponsors.length < MAX_SPONSORS;

  return (
    <div className={cn('flex flex-col gap-6', !loaded && 'invisible')}>
      {(title || hasRoom) && (
        <div>
          <h3 className="mb-2 font-semibold">Title sponsor</h3>
          {title ? (
            <SponsorTile sponsor={title} onOpen={() => setOpen(title)} className="h-32" />
          ) : (
            <AddTile label="Add title sponsor" onClick={() => setOpen('title')} className="h-24" />
          )}
        </div>
      )}
      <div>
        <h3 className="mb-2 font-semibold">{title ? 'Other sponsors' : 'Sponsors'}</h3>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {others.map((s) => (
            <li key={s._id}>
              <SponsorTile sponsor={s} onOpen={() => setOpen(s)} className="h-24" />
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
      <FormDialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent>
          {open && (
            <SponsorForm
              sponsor={typeof open === 'string' ? null : open}
              startAsTitle={typeof open === 'string' ? open === 'title' : open.isTitle}
              onClose={() => setOpen(null)}
            />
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
  startAsTitle,
  onClose,
}: {
  sponsor: Sponsor | null;
  startAsTitle: boolean;
  onClose: () => void;
}) {
  const { id } = useTournament();
  const save = useAction(api.sponsors.save);
  const remove = useMutation(api.sponsors.remove);
  const confirm = useConfirm();
  const [name, setName] = useState(sponsor?.name ?? '');
  const [isTitle, setIsTitle] = useState(startAsTitle);
  const [logo, setLogo] = useState<(PickedPhoto & { color: string; ratio: number }) | null>(null);
  const otherTitle = useSponsors().find((s) => s.isTitle && s._id !== sponsor?._id);
  const [busy, setBusy] = useState<'logo' | 'saving' | null>(null);
  const newLabel = startAsTitle ? 'Add title sponsor' : 'Add sponsor';
  const changed = name.trim() !== (sponsor?.name ?? '') || isTitle !== startAsTitle || logo !== null;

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

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy('saving');
    const picked = logo && { bytes: await logo.file.arrayBuffer(), color: logo.color, ratio: logo.ratio };
    const ok = await attempt(
      () => save({ tournamentId: id, sponsorId: sponsor?._id, name, isTitle, logo: picked ?? undefined }),
      'Could not save the sponsor. Try again.',
    );
    setBusy(null);
    // Closed early, there may be another sponsor open by now.
    if (ok && form.isConnected) onClose();
  }

  async function removeSponsor(button: HTMLButtonElement) {
    if (!sponsor) return;
    const sure = await confirm({
      title: `Remove ${sponsor.name}?`,
      body: 'Their name and logo go from the live page and every new picture.',
      action: 'Remove sponsor',
      destructive: true,
    });
    if (!sure) return;
    const removed = await attempt(() => remove({ sponsorId: sponsor._id }), `Could not remove ${sponsor.name}`);
    if (removed && button.isConnected) onClose();
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      data-unsaved={busy === 'logo' || (changed && !busy)}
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
            value={name}
            onChange={(e) => setName(e.target.value)}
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
                  name,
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
            <Checkbox checked={isTitle} onCheckedChange={(checked) => setIsTitle(checked === true)} />
            Title sponsor
          </label>
          {isTitle && otherTitle && (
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
          onClick={(e) => void removeSponsor(e.currentTarget)}
          className="-ml-4 self-start"
        >
          <Trash2 /> Remove sponsor
        </Button>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary" disabled={!!busy}>
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={!!busy || !name.trim() || !changed}>
          {busy === 'saving' ? 'Saving…' : 'Save sponsor'}
        </Button>
      </DialogFooter>
    </form>
  );
}
