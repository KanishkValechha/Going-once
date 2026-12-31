'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { ImagePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';

export type PickedPhoto = { file: File; previewUrl: string };

/** Preview plus one button to choose a photo. The upload happens on save. */
export function PhotoField({
  noun,
  currentUrl,
  picked,
  onPick,
  fallback,
  preview,
}: {
  noun: 'logo' | 'photo';
  currentUrl: string | null;
  picked: PickedPhoto | null;
  onPick: (photo: PickedPhoto | null) => void;
  /** Shown when there is no image yet. */
  fallback: ReactNode;
  /** Shown in place of the image, when it needs more than a small square. */
  preview?: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const previewUrl = picked?.previewUrl;
  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const src = previewUrl ?? currentUrl;
  return (
    <div className="flex items-center gap-4">
      {src ? (preview ?? <img src={src} alt="" className="size-14 rounded-lg bg-surface-2 object-cover" />) : fallback}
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
