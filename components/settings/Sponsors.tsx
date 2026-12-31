'use client';

import { useState, type FormEvent } from 'react';
import { useAction, useMutation } from 'convex/react';
import { ChevronDown, ChevronUp, Megaphone, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import { useTournament } from '@/components/shell/TournamentContext';
import { SponsorBoard } from '@/components/sponsors/SponsorBoard';
import { SponsorBoards } from '@/components/sponsors/SponsorBoards';
import { useSponsors, type Sponsor } from '@/components/sponsors/SponsorsProvider';
import { PhotoField, type PickedPhoto } from '@/components/squads/PhotoField';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { MAX_SPONSORS, SPONSOR_NAME_LENGTH, type SponsorSize } from '@/convex/lib/sponsors';
import { attempt } from '@/helpers/errors';
import { prepareLogo } from '@/helpers/logo';
import { cn } from '@/lib/utils';

const SIZE_LABELS: Record<SponsorSize, string> = { large: 'Large', medium: 'Medium', small: 'Small' };

/** The tournament's sponsors, in the order everyone sees them. */
export function Sponsors() {
  const sponsors = useSponsors();
  /** The sponsor being changed, or `new`. */
  const [open, setOpen] = useState<Sponsor | 'new' | null>(null);

  return (
    <div className="flex flex-col items-start gap-5">
      {sponsors.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No sponsors yet"
          body="Start with the name. The logo can come later."
          action={
            <Button onClick={() => setOpen('new')}>
              <Plus /> Add a sponsor
            </Button>
          }
          className="self-stretch"
        />
      ) : (
        <>
          {/* The same boards everyone else sees, so nobody has to open the live page to check. */}
          <SponsorBoards className="self-stretch overflow-hidden rounded-xl px-[3px] lg:[--sponsors:6rem]" />
          <ul className="ruled self-stretch">
            {sponsors.map((s, i) => (
              <SponsorRow
                key={s._id}
                sponsor={s}
                isFirst={sponsors[i - 1]?.size !== s.size}
                isLast={sponsors[i + 1]?.size !== s.size}
                onOpen={() => setOpen(s)}
              />
            ))}
          </ul>
          {sponsors.length < MAX_SPONSORS ? (
            <Button variant="secondary" onClick={() => setOpen('new')}>
              <Plus /> Add a sponsor
            </Button>
          ) : (
            <p className="text-muted-foreground">There is room for {MAX_SPONSORS} sponsors.</p>
          )}
        </>
      )}
      <FormDialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent>
          {open && <SponsorSheet sponsor={open === 'new' ? null : open} onClose={() => setOpen(null)} />}
        </DialogContent>
      </FormDialog>
    </div>
  );
}

function SponsorRow({
  sponsor,
  isFirst,
  isLast,
  onOpen,
}: {
  sponsor: Sponsor;
  /** Of its size. Sponsors only move among their own. */
  isFirst: boolean;
  isLast: boolean;
  onOpen: () => void;
}) {
  const move = useMutation(api.sponsors.move);
  const go = (direction: 'up' | 'down') =>
    void attempt(() => move({ sponsorId: sponsor._id, direction }), `Could not move ${sponsor.name}`);
  return (
    <li className="ruled-row flex items-center gap-1">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-20 min-w-0 flex-1 items-center gap-3 py-3 text-left -outline-offset-3 sm:gap-4"
      >
        <SponsorBoard {...sponsor} className="h-14 w-24 shrink-0 rounded-lg ring-1 ring-border" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 leading-snug font-semibold">{sponsor.name}</span>
          <span className="mt-0.5 block text-[0.9375rem] text-muted-foreground">
            {SIZE_LABELS[sponsor.size]}
            {!sponsor.logoUrl && ', no logo yet'}
          </span>
        </span>
      </button>
      {!(isFirst && isLast) && (
        <span className="flex shrink-0">
          <Button
            variant="ghost"
            size="icon"
            disabled={isFirst}
            aria-label={`Move ${sponsor.name} up`}
            onClick={() => go('up')}
            className="disabled:bg-transparent disabled:opacity-30"
          >
            <ChevronUp className="size-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled={isLast}
            aria-label={`Move ${sponsor.name} down`}
            onClick={() => go('down')}
            className="disabled:bg-transparent disabled:opacity-30"
          >
            <ChevronDown className="size-5" />
          </Button>
        </span>
      )}
    </li>
  );
}

function SponsorSheet({ sponsor, onClose }: { sponsor: Sponsor | null; onClose: () => void }) {
  const { id } = useTournament();
  const save = useAction(api.sponsors.save);
  const remove = useMutation(api.sponsors.remove);
  const confirm = useConfirm();
  const [name, setName] = useState(sponsor?.name ?? '');
  const [size, setSize] = useState<SponsorSize>(sponsor?.size ?? 'medium');
  const [logo, setLogo] = useState<(PickedPhoto & { color: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = name.trim() !== (sponsor?.name ?? '') || size !== (sponsor?.size ?? 'medium') || logo !== null;

  async function pick(photo: PickedPhoto | null) {
    if (!photo) return;
    URL.revokeObjectURL(photo.previewUrl);
    try {
      const { file, color } = await prepareLogo(photo.file);
      setLogo({ file, color, previewUrl: URL.createObjectURL(file) });
    } catch {
      toast.error('That file didn’t open as a picture. Try a JPG or PNG, or a screenshot of the logo.');
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const picked = logo && { bytes: await logo.file.arrayBuffer(), color: logo.color };
    const ok = await attempt(
      () => save({ tournamentId: id, sponsorId: sponsor?._id, name, size, logo: picked ?? undefined }),
      'Could not save the sponsor. Try again.',
    );
    setBusy(false);
    if (ok) onClose();
  }

  async function removeSponsor() {
    if (!sponsor) return;
    const sure = await confirm({
      title: `Remove ${sponsor.name}?`,
      body: 'Their name and logo go from the live page and every new picture.',
      action: 'Remove sponsor',
      destructive: true,
    });
    if (sure && (await attempt(() => remove({ sponsorId: sponsor._id }), `Could not remove ${sponsor.name}`)))
      onClose();
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      data-unsaved={changed && !busy}
      className="flex flex-col gap-5"
      aria-label={sponsor ? sponsor.name : 'New sponsor'}
    >
      <DialogHeader>
        <DialogTitle>{sponsor ? sponsor.name : 'Add a sponsor'}</DialogTitle>
        <DialogDescription className="sr-only">Their name, their logo and where they come.</DialogDescription>
      </DialogHeader>
      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5">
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
            previewClassName="hidden"
          />
        </Field>
        <Field label="Size">
          <Segmented
            label="Size"
            value={size}
            onChange={setSize}
            options={[
              { value: 'large', label: SIZE_LABELS.large },
              { value: 'medium', label: SIZE_LABELS.medium },
              { value: 'small', label: SIZE_LABELS.small },
            ]}
          />
        </Field>
        <Preview
          size={size}
          name={name.trim() || 'Their name'}
          logoUrl={logo?.previewUrl ?? sponsor?.logoUrl ?? null}
          logoColor={logo?.color ?? sponsor?.logoColor}
        />
      </fieldset>
      {sponsor && (
        <Button
          variant="destructive-quiet"
          disabled={busy}
          onClick={() => void removeSponsor()}
          className="-ml-4 self-start"
        >
          <Trash2 /> Remove sponsor
        </Button>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary" disabled={busy}>
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={busy || !name.trim() || !changed}>
          {busy ? 'Saving…' : 'Save sponsor'}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Their board among others, at the size picked. */
function Preview({ size, ...board }: Pick<Sponsor, 'size' | 'name' | 'logoUrl' | 'logoColor'>) {
  return (
    <div className="flex h-24 gap-[3px] overflow-hidden rounded-xl bg-ink p-[3px]">
      <div className={cn('min-w-0', { large: 'flex-3', medium: 'flex-2', small: 'flex-[1.4]' }[size])}>
        <SponsorBoard size={size} {...board} />
      </div>
      <div className="flex-2 bg-white/14" />
      <div className="flex-[1.4] bg-white/14" />
    </div>
  );
}
