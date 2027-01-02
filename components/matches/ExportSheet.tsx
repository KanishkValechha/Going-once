'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ImageDown } from 'lucide-react';
import { toast } from 'sonner';
import { Logo } from '@/components/brand/Logo';
import { SponsorSheet } from '@/components/sponsors/SponsorSheet';
import { useSponsorsLoaded } from '@/components/sponsors/SponsorsProvider';
import { Button } from '@/components/ui/button';
import { downloadNodeAsPng } from '@/helpers/exportImage';
import { nameFit } from '@/helpers/fit';
import { attempt } from '@/helpers/errors';
import { cn } from '@/lib/utils';

type Sheet = {
  /** The tournament's name. */
  title: string;
  /** One line under the title, such as how far through the matches are. */
  detail?: string;
  /** What the picture shows. Ends the file name. */
  kind: 'table' | 'matches';
  /** Goes in the blue heading, under the title. */
  top?: ReactNode;
  /** For a single table, or a short list of matches. People open these on a phone, so less width means bigger text. */
  narrow?: 'table' | 'list';
  children: ReactNode;
};

/**
 * Saves `children` as a titled image. The sheet is laid out off screen at a
 * fixed width, so a phone produces the same picture as a laptop.
 */
export function SaveImageButton({ title, detail, kind, top, narrow, children }: Sheet) {
  const [busy, setBusy] = useState(false);
  const isReady = useSponsorsLoaded();
  return (
    <>
      <Button variant="secondary" disabled={busy} onClick={() => setBusy(true)}>
        <ImageDown /> {busy ? 'Saving…' : 'Save as image'}
      </Button>
      {busy && isReady && (
        <ExportSheet title={title} detail={detail} kind={kind} top={top} narrow={narrow} onDone={() => setBusy(false)}>
          {children}
        </ExportSheet>
      )}
    </>
  );
}

function ExportSheet({ title, detail, kind, top, narrow, onDone, children }: Sheet & { onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !ref.current) return;
    started.current = true;
    const node = ref.current;
    void attempt(
      () => downloadNodeAsPng(node, title, kind),
      'Could not save the image. Reload the page and try again.',
    ).then((ok) => {
      if (ok) toast.success('Image saved');
      done.current();
    });
  }, [title, kind]);

  return createPortal(
    <div aria-hidden inert className="pointer-events-none fixed top-0 left-[-9999px]">
      <div
        ref={ref}
        className={cn('bg-background', narrow === 'list' ? 'w-[34rem]' : narrow ? 'w-[44rem]' : 'w-[70rem]')}
      >
        <div className={cn('court py-7', narrow === 'list' ? 'px-7' : 'px-10')}>
          <div className="flex items-center justify-between gap-10">
            <div className="@container min-w-0 flex-1">
              <p
                style={nameFit(title)}
                className={cn(
                  'display',
                  narrow ? 'text-[min(2rem,var(--name-fit))]' : 'text-[min(3rem,var(--name-fit))]',
                )}
              >
                {title}
              </p>
              {detail && <p className={cn('text-white/90', narrow ? 'mt-2 text-lg' : 'mt-3 text-xl')}>{detail}</p>}
            </div>
            <Logo className={cn('shrink-0', narrow ? 'h-10' : 'h-14')} />
          </div>
          {top && <div className="mt-8">{top}</div>}
        </div>
        <SponsorSheet only="title" className={cn('border-b border-border px-6 py-5', !narrow && 'text-xl')} />
        <div className={cn('flex flex-col gap-8 p-10', narrow === 'list' && 'px-7 py-8')}>{children}</div>
        <SponsorSheet only="others" className={cn('border-t border-border px-6 py-7', !narrow && 'text-xl')} />
      </div>
    </div>,
    document.body,
  );
}
