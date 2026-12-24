'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ImageDown } from 'lucide-react';
import { toast } from 'sonner';
import { CourtLines } from '@/components/brand/CourtLines';
import { Logo } from '@/components/brand/Logo';
import { Button } from '@/components/ui/button';
import { downloadNodeAsPng } from '@/helpers/exportImage';
import { attempt } from '@/helpers/errors';
import { cn } from '@/lib/utils';

type Sheet = {
  title: string;
  /** One line under the title, such as how far through the matches are. */
  detail?: string;
  filename: string;
  /** Goes in the blue heading, under the title. */
  top?: ReactNode;
  /** For a single table. People open these on a phone, so less width means bigger text. */
  narrow?: boolean;
  children: ReactNode;
};

/**
 * Saves `children` as a titled image. The sheet is laid out off screen at a
 * fixed width, so a phone produces the same picture as a laptop.
 */
export function SaveImageButton({ title, detail, filename, top, narrow, children }: Sheet) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button variant="secondary" disabled={busy} onClick={() => setBusy(true)}>
        <ImageDown /> {busy ? 'Saving…' : 'Save as image'}
      </Button>
      {busy && (
        <ExportSheet
          title={title}
          detail={detail}
          filename={filename}
          top={top}
          narrow={narrow}
          onDone={() => setBusy(false)}
        >
          {children}
        </ExportSheet>
      )}
    </>
  );
}

function ExportSheet({ title, detail, filename, top, narrow, onDone, children }: Sheet & { onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !ref.current) return;
    started.current = true;
    const node = ref.current;
    void attempt(() => downloadNodeAsPng(node, filename), 'Could not save the image').then((ok) => {
      if (ok) toast.success('Image saved');
      done.current();
    });
  }, [filename]);

  return createPortal(
    <div aria-hidden inert className="pointer-events-none fixed top-0 left-[-9999px]">
      <div ref={ref} className={cn('bg-background', narrow ? 'w-[44rem]' : 'w-[70rem]')}>
        <div className="court px-10 py-8">
          {!narrow && <CourtLines />}
          <div className="flex items-center justify-between gap-10">
            <div className="min-w-0">
              <p className={cn('display', narrow ? 'text-[2.625rem]' : 'text-5xl')}>{title}</p>
              {detail && <p className="mt-3 text-xl text-white/90">{detail}</p>}
            </div>
            <Logo className="h-14 shrink-0" />
          </div>
          {top && <div className="mt-8">{top}</div>}
        </div>
        <div className="flex flex-col gap-8 p-10">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
