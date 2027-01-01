'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ImageDown, Share2 } from 'lucide-react';
import { CopyLinkButton } from '@/components/share/CopyLinkButton';
import { SharePoster } from '@/components/share/SharePoster';
import { SponsoredPoster } from '@/components/share/SponsoredPoster';
import { useSponsors, useSponsorsLoaded } from '@/components/sponsors/SponsorsProvider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { downloadFile, nodeToPng } from '@/helpers/exportImage';
import type { Shareable } from '@/helpers/share';

/** What Instagram and WhatsApp ask for. */
const STORY = { width: 1080, height: 1920 };

type Picture = { file: File; src: string };

/**
 * Instagram takes pictures, not links. This makes one and shows it first, then
 * hands it to the phone's share sheet, which has Instagram in it. Making it
 * before the tap matters too: browsers only allow sharing straight after one.
 */
export function SharePictureDialog({
  share,
  opener,
  onClose,
}: {
  share: Shareable;
  /** The button that opened this. It gets the focus back. */
  opener: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}) {
  // A live score keeps moving. The picture is of the moment it was asked for.
  const [still] = useState(share);
  const [picture, setPicture] = useState<Picture | null>(null);
  const [failed, setFailed] = useState(false);
  const isReady = useSponsorsLoaded();
  const canShare = !!picture && !!navigator.canShare?.({ files: [picture.file] });

  useEffect(() => () => void (picture && URL.revokeObjectURL(picture.src)), [picture]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="sm:max-w-md"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          opener.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Picture for your story</DialogTitle>
          <DialogDescription>
            For Instagram or a WhatsApp status. To make the link tappable on Instagram, copy it and add a link sticker.
          </DialogDescription>
        </DialogHeader>
        <div className="mx-auto flex aspect-[9/16] h-[min(26rem,48dvh)] items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-2">
          {picture ? (
            <img src={picture.src} alt={`${still.title}. ${still.headline}`} className="size-full" />
          ) : failed ? (
            <p role="alert" className="p-6 text-center text-muted-foreground">
              The picture didn’t work. Reload the page and try again.
            </p>
          ) : (
            <Spinner label="Making the picture" offline />
          )}
        </div>
        <div className="flex flex-col gap-2">
          {canShare && (
            // Closing the share sheet rejects too, and needs no message.
            <Button onClick={() => void navigator.share({ files: [picture.file] }).catch(() => {})}>
              <Share2 /> Share picture
            </Button>
          )}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-2">
            <Button
              variant={canShare ? 'secondary' : 'default'}
              disabled={!picture}
              onClick={() => picture && downloadFile(picture.file)}
            >
              <ImageDown /> Save picture
            </Button>
            <CopyLinkButton url={still.url} />
          </div>
        </div>
      </DialogContent>
      {isReady && !picture && !failed && (
        <OffScreenPoster
          share={still}
          onDone={(file) => (file ? setPicture({ file, src: URL.createObjectURL(file) }) : setFailed(true))}
        />
      )}
    </Dialog>
  );
}

function OffScreenPoster({ share, onDone }: { share: Shareable; onDone: (file: File | null) => void }) {
  const Poster = useSponsors().length > 0 ? SponsoredPoster : SharePoster;
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);

  useEffect(() => {
    // Closing the dialog doesn't stop the drawing, so what comes of it is dropped.
    let closed = false;
    const finish = (file: File | null) => !closed && done.current(file);
    nodeToPng(ref.current!, `${share.title} story`, STORY).then(finish, (e) => {
      console.error(e);
      finish(null);
    });
    return () => void (closed = true);
  }, [share.title]);

  return createPortal(
    <div aria-hidden inert className="pointer-events-none fixed top-0 left-[-9999px]">
      <div ref={ref}>
        <Poster share={share} />
      </div>
    </div>,
    document.body,
  );
}
