'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { ImagePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type PickedPhoto = { file: File; previewUrl: string };

/** Preview plus one button to choose a photo. The upload happens on save. */
export function PhotoField({
  noun,
  currentUrl,
  picked,
  onPick,
  fallback,
  previewClassName,
}: {
  noun: 'logo' | 'photo';
  currentUrl: string | null;
  picked: PickedPhoto | null;
  onPick: (photo: PickedPhoto | null) => void;
  /** Shown when there is no image yet. */
  fallback: ReactNode;
  previewClassName?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const previewUrl = picked?.previewUrl;
  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const src = previewUrl ?? currentUrl;
  return (
    <div className="flex items-center gap-4">
      {src ? (
        <img src={src} alt="" className={cn('size-14 rounded-lg bg-surface-2 object-cover', previewClassName)} />
      ) : (
        fallback
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPick({ file, previewUrl: URL.createObjectURL(file) });
          e.target.value = '';
        }}
      />
      <Button variant="secondary" onClick={() => input.current?.click()}>
        <ImagePlus /> {src ? `Change ${noun}` : `Add ${noun}`}
      </Button>
    </div>
  );
}
