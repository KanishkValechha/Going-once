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

/**
 * Saves `children` as a titled image. The sheet is laid out off screen at a
 * fixed width, so a phone produces the same picture as a laptop.
 */
export function SaveImageButton({
  title,
  filename,
  top,
  children,
}: {
  title: string;
  filename: string;
  /** Goes in the blue heading, under the title. */
  top?: ReactNode;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button variant="secondary" disabled={busy} onClick={() => setBusy(true)}>
        <ImageDown /> {busy ? 'Saving…' : 'Save as image'}
      </Button>
      {busy && (
        <ExportSheet title={title} filename={filename} top={top} onDone={() => setBusy(false)}>
          {children}
        </ExportSheet>
      )}
    </>
  );
}

function ExportSheet({
  title,
  filename,
  top,
  onDone,
  children,
}: {
  title: string;
  filename: string;
  top?: ReactNode;
  onDone: () => void;
  children: ReactNode;
}) {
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
      <div ref={ref} className="w-[1120px] bg-background">
        <div className="court p-10">
          <CourtLines />
          <Logo className="h-14" />
          <p className="display mt-10 text-6xl">{title}</p>
          {top && <div className="mt-8">{top}</div>}
        </div>
        <div className="flex flex-col gap-8 p-10">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
