'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, ImageDown, Share2 } from 'lucide-react';
import { SharePoster } from '@/components/share/SharePoster';
import { useCopy } from '@/components/share/useCopy';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { attempt } from '@/helpers/errors';
import { downloadFile, nodeToPng } from '@/helpers/exportImage';
import type { Shareable } from '@/helpers/share';

type Picture = { file: File; src: string };

/**
 * Instagram takes pictures, not links. This makes one and shows it first, then
 * hands it to the phone's share sheet, which has Instagram in it. Making it
 * before the tap matters too: browsers only allow sharing straight after one.
 */
export function SharePictureDialog({ share, onClose }: { share: Shareable; onClose: () => void }) {
  // A live score keeps moving. The picture is of the moment it was asked for.
  const [still] = useState(share);
  const [picture, setPicture] = useState<Picture | null>(null);
  const [failed, setFailed] = useState(false);
  const { copied, copy } = useCopy(still.url);
  const canShare = !!picture && !!navigator.canShare?.({ files: [picture.file] });

  useEffect(() => () => void (picture && URL.revokeObjectURL(picture.src)), [picture]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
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
            <p className="p-6 text-center text-muted-foreground">The picture didn’t work. Close this and try again.</p>
          ) : (
            <Spinner label="Making the picture" />
          )}
        </div>
        <div className="flex flex-col gap-2">
          {canShare && (
            // Closing the share sheet rejects too, and needs no message.
            <Button onClick={() => void navigator.share({ files: [picture.file] }).catch(() => {})}>
              <Share2 /> Share picture
            </Button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={canShare ? 'secondary' : 'default'}
              disabled={!picture}
              onClick={() => picture && downloadFile(picture.file)}
            >
              <ImageDown /> Save picture
            </Button>
            <Button variant="secondary" onClick={() => void copy()}>
              {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
        </div>
      </DialogContent>
      {!picture && !failed && (
        <OffScreenPoster
          share={still}
          onDone={(file) => (file ? setPicture({ file, src: URL.createObjectURL(file) }) : setFailed(true))}
        />
      )}
    </Dialog>
  );
}

function OffScreenPoster({ share, onDone }: { share: Shareable; onDone: (file: File | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !ref.current) return;
    started.current = true;
    const node = ref.current;
    let file: File | null = null;
    void attempt(async () => {
      file = await nodeToPng(node, `${share.title} story`);
    }, 'Could not make the picture').then(() => done.current(file));
  }, [share.title]);

  return createPortal(
    <div aria-hidden inert className="pointer-events-none fixed top-0 left-[-9999px]">
      <div ref={ref}>
        <SharePoster share={share} />
      </div>
    </div>,
    document.body,
  );
}
