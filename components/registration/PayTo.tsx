import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { QrCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, FieldError, invalidProps } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LIMITS, type payToProblem } from '@/convex/lib/registration';
import { errorMessage } from '@/helpers/errors';
import { readQrCodes } from '@/helpers/readQr';
import { readUpiCode } from '@/helpers/upi';

/** As typed. An empty one isn't given. */
type PayToDraft = { upiId: string; upiPhone: string; payeeName: string };

/**
 * Where the entry fee goes. The QR code is the way most people know, so it comes first, and the fields for the other two
 * only show once somebody wants them. Sits in a grid of two columns, right after the fee.
 */
export function PayTo({
  value,
  onChange,
  isReading,
  setIsReading,
  problem = null,
}: {
  value: PayToDraft;
  onChange: (patch: Partial<PayToDraft>) => void;
  /** A picked QR code isn't in the value yet. Whoever sends the value has to wait for it. */
  isReading: boolean;
  setIsReading: (isReading: boolean) => void;
  /** What to put right, once somebody has tried to go on. */
  problem?: ReturnType<typeof payToProblem>;
}) {
  const [opened, setOpened] = useState({ upiId: value.upiId !== '', upiPhone: value.upiPhone !== '' });
  const [readId, setReadId] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const uploadButton = useRef<HTMLButtonElement>(null);
  /** The picture being read. Another one, typing an ID, or leaving makes its result useless. */
  const picture = useRef<File | null>(null);
  const latest = useRef({ value, onChange });

  // Reading takes a moment, and the fee or the name may be typed meanwhile.
  useEffect(() => {
    latest.current = { value, onChange };
  }, [value, onChange]);

  useEffect(
    () => () => {
      picture.current = null;
      setIsReading(false);
    },
    [setIsReading],
  );

  const hasUpiId = opened.upiId || value.upiId !== '';
  const hasPhone = opened.upiPhone || value.upiPhone !== '';
  const isEmpty = !hasUpiId && !hasPhone;
  const wrong = failure === null ? problem : ({ field: 'qr', text: failure } as const);

  async function pick(file: File | undefined) {
    if (!file) return;
    picture.current = file;
    setIsReading(true);
    setFailure(null);
    try {
      const payee = readUpiCode(await readQrCodes(file));
      if (picture.current !== file) return;
      flushSync(() => {
        fillIn(payee);
        // A disabled button can't get the focus.
        setIsReading(false);
      });
      // The button that was pressed is gone, so a keyboard would start again at the top of the page.
      if (document.activeElement === document.body) uploadButton.current?.focus({ preventScroll: true });
    } catch (e) {
      if (picture.current !== file) return;
      setIsReading(false);
      setFailure(errorMessage(e, 'Could not read the picture. Check your connection and try again.'));
    }
  }

  /** A name typed while the picture was being read stays. */
  function fillIn(payee: { upiId: string; payeeName: string }) {
    const hasNewName = latest.current.value.payeeName !== value.payeeName;
    latest.current.onChange(hasNewName ? { upiId: payee.upiId } : payee);
    setReadId(payee.upiId);
    setOpened((current) => ({ ...current, upiId: true }));
  }

  function change(patch: Partial<PayToDraft>) {
    setFailure(null);
    onChange(patch);
  }

  function open(field: 'upiId' | 'upiPhone') {
    setFailure(null);
    setOpened({ ...opened, [field]: true });
  }

  const upload = (
    <Button
      ref={uploadButton}
      id="pay-qr"
      variant={isEmpty ? 'default' : 'ghost'}
      disabled={isReading}
      onClick={() => input.current?.click()}
      className={isEmpty ? 'w-full px-2' : 'px-2 text-court'}
      {...invalidProps('pay-qr', wrong?.field === 'qr')}
    >
      <QrCode /> {uploadLabel(isReading, value.upiId !== '')}
    </Button>
  );

  return (
    <>
      {isEmpty && (
        <div className="min-w-0">
          <Label>Where players pay</Label>
          {upload}
        </div>
      )}
      {hasUpiId && (
        <Field label={readId === value.upiId ? 'UPI ID from your QR' : 'Your UPI ID'} htmlFor="pay-upiId">
          <Input
            id="pay-upiId"
            value={value.upiId}
            onChange={(e) => {
              picture.current = null;
              setIsReading(false);
              change({ upiId: e.target.value });
            }}
            placeholder="name@bank"
            autoFocus={value.upiId === ''}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            {...invalidProps('pay-upiId', wrong?.field === 'upiId')}
          />
        </Field>
      )}
      {hasPhone && (
        <Field label="Phone number for UPI" htmlFor="pay-upiPhone" className={hasUpiId ? 'col-span-full' : undefined}>
          <Input
            id="pay-upiPhone"
            type="tel"
            value={value.upiPhone}
            onChange={(e) => change({ upiPhone: e.target.value })}
            placeholder="98765 43210"
            autoFocus={value.upiPhone === ''}
            autoComplete="off"
            {...invalidProps('pay-upiPhone', wrong?.field === 'upiPhone')}
          />
        </Field>
      )}
      {!isEmpty && (
        <Field label="Name on that account" htmlFor="pay-payeeName" className="col-span-full">
          <Input
            id="pay-payeeName"
            value={value.payeeName}
            maxLength={LIMITS.name}
            onChange={(e) => change({ payeeName: e.target.value })}
            placeholder="Optional"
            autoComplete="off"
          />
        </Field>
      )}
      <div className="col-span-full">
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          tabIndex={-1}
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {wrong && (
          <FieldError id={`pay-${wrong.field}`} className="mt-0 mb-1.5">
            {/* After a picture nobody pressed Next, so focus isn't moving here to read it out. */}
            <span role={failure === null ? undefined : 'alert'}>{wrong.text}</span>
          </FieldError>
        )}
        <div className="-ml-2 flex flex-wrap">
          {!isEmpty && upload}
          {!hasUpiId && (
            <Button variant="ghost" className="px-2 text-court" onClick={() => open('upiId')}>
              Type a UPI ID
            </Button>
          )}
          {!hasPhone && (
            <Button variant="ghost" className="px-2 text-court" onClick={() => open('upiPhone')}>
              {hasUpiId ? 'Add a phone number' : 'Use a phone number'}
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

function uploadLabel(isReading: boolean, hasUpiId: boolean): string {
  if (isReading) return 'Reading…';
  return hasUpiId ? 'Change QR code' : 'Upload UPI QR code';
}
