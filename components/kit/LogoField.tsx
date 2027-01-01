'use client';

import { useEffect, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { Crest } from '@/components/kit/Crest';
import { useKit } from '@/components/kit/KitProvider';
import { Button } from '@/components/ui/button';
import { FieldError, invalidProps } from '@/components/ui/field';
import { errorMessage } from '@/helpers/errors';
import { prepareCrest, type PreparedLogo } from '@/helpers/prepareCrest';

/** One button to add a logo. Cutting it out and finding its colours happens here, before anybody has to wait for a save. */
export function LogoField({
  onPick,
  onRemove,
  busy,
  setBusy,
}: {
  onPick: (logo: PreparedLogo) => void | Promise<void>;
  onRemove: () => void;
  /** The logo isn't in place yet. Whoever uses it has to wait. */
  busy: boolean;
  setBusy: (busy: boolean) => void;
}) {
  const { logo } = useKit();
  const input = useRef<HTMLInputElement>(null);
  const [failure, setFailure] = useState<string | null>(null);

  // Cutting it out takes a moment, and the name may be typed meanwhile.
  const latest = useRef(onPick);
  useEffect(() => {
    latest.current = onPick;
  }, [onPick]);

  async function pick(file: File) {
    setBusy(true);
    setFailure(null);
    try {
      const prepared = await prepareCrest(file);
      if (prepared) await latest.current(prepared);
      else setFailure('There is nothing in that picture. Try another one.');
    } catch (e) {
      setFailure(errorMessage(e, 'Could not use that picture. Try a JPG or PNG.'));
    }
    setBusy(false);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {logo && (
          <span className="mr-2 flex size-20 items-center justify-center rounded-xl bg-court">
            <Crest size="3.75rem" most={1.15} />
          </span>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void pick(file);
            e.target.value = '';
          }}
        />
        <Button
          id="logo"
          variant="secondary"
          disabled={busy}
          onClick={() => input.current?.click()}
          {...invalidProps('logo', failure !== null)}
        >
          <ImagePlus /> {logo ? 'Change' : 'Add your logo'}
        </Button>
        {logo && (
          <Button
            variant="destructive-quiet"
            disabled={busy}
            onClick={() => {
              setFailure(null);
              onRemove();
            }}
          >
            Remove
          </Button>
        )}
      </div>
      <div role="alert">{failure && <FieldError id="logo">{failure}</FieldError>}</div>
    </div>
  );
}
