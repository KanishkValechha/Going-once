'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ImageDown } from 'lucide-react';
import { toast } from 'sonner';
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
  children,
}: {
  title: string;
  filename: string;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button variant="secondary" disabled={busy} onClick={() => setBusy(true)}>
        <ImageDown /> {busy ? 'Saving…' : 'Save as image'}
      </Button>
      {busy && (
        <ExportSheet title={title} filename={filename} onDone={() => setBusy(false)}>
          {children}
        </ExportSheet>
      )}
    </>
  );
}

function ExportSheet({
  title,
  filename,
  onDone,
  children,
}: {
  title: string;
  filename: string;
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
      <div ref={ref} className="flex w-[1120px] flex-col gap-8 bg-background p-10">
        <div className="flex items-center justify-between gap-6">
          <p className="display text-4xl">{title}</p>
          <Logo size="md" />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
