import { useMemo, useState, type ReactNode } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { attempt } from '@/helpers/errors';
import { formatPhone, formatRupees } from '@/helpers/format';
import { buildUpiUri, qrPng } from '@/helpers/upi';

/** How a player pays the entry fee: a QR code with the amount in it, a phone number, or either one. */
export function Payment({
  amount,
  upiId,
  upiPhone,
  payeeName,
  tournamentName,
}: {
  amount: number;
  upiId?: string;
  upiPhone?: string;
  payeeName?: string;
  tournamentName: string;
}) {
  const summary = (
    <div>
      <p className="figure text-4xl">{formatRupees(amount)}</p>
      {payeeName && <p className="mt-1 wrap-break-word text-muted-foreground">to {payeeName}</p>}
    </div>
  );
  return (
    <div className="flex flex-col gap-5">
      {upiId ? (
        <PayByQr
          upiId={upiId}
          uri={buildUpiUri({ upiId, payeeName: payeeName ?? tournamentName, amount, note: `${tournamentName} entry` })}
        >
          {summary}
        </PayByQr>
      ) : (
        summary
      )}
      {upiPhone && (
        <div className="flex flex-col gap-2">
          {upiId && <p className="border-t border-border pt-5">Or pay this phone number:</p>}
          <p className="text-2xl font-semibold tabular-nums select-all">{formatPhone(upiPhone)}</p>
          <CopyButton text={upiPhone} what="number" />
          <p className="text-[0.9375rem] text-muted-foreground">
            In your UPI app, choose to pay a phone number. Paste this one and enter {formatRupees(amount)}.
          </p>
        </div>
      )}
    </div>
  );
}

function PayByQr({ upiId, uri, children }: { upiId: string; uri: string; children: ReactNode }) {
  const qr = useMemo(() => qrPng(uri), [uri]);
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
      <img
        src={qr}
        alt={`UPI QR code to pay ${upiId}`}
        className="mx-auto size-56 shrink-0 rounded-lg border border-border sm:mx-0"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          {children}
          <p className="font-semibold break-all select-all">{upiId}</p>
        </div>
        <CopyButton text={upiId} what="UPI ID" />
        <Button asChild variant="secondary">
          <a href={qr} download="upi-qr.png">
            <Download /> Save QR code
          </a>
        </Button>
        <p className="text-[0.9375rem] text-muted-foreground">
          On this phone? Copy the UPI ID, or save the QR code and open it from your UPI app’s scanner.
        </p>
      </div>
    </div>
  );
}

function CopyButton({ text, what }: { text: string; what: 'UPI ID' | 'number' }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (
      !(await attempt(
        () => navigator.clipboard.writeText(text),
        `Could not copy. Select the ${what} and copy it instead.`,
      ))
    )
      return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <Button variant="secondary" onClick={() => void copy()}>
      {copied ? <Check /> : <Copy />} {copied ? 'Copied' : `Copy ${what}`}
    </Button>
  );
}
