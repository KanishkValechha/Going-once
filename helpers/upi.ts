import { ConvexError } from 'convex/values';
import { encode } from 'uqr';
import { isUpiId, LIMITS } from '@/convex/lib/registration';

/** The payment link a UPI app reads from a QR code, with the amount already filled in. */
export function buildUpiUri(payment: { upiId: string; payeeName: string; amount: number; note: string }): string {
  // Cut by whole characters: slicing a string can split one in half, which can't be encoded.
  const plain = (text: string) =>
    encodeURIComponent([...text.replace(/[^\p{L}\p{M}\p{N} ]/gu, '').trim()].slice(0, 50).join(''));
  return (
    `upi://pay?pa=${payment.upiId}&pn=${plain(payment.payeeName) || 'Organizer'}` +
    `&am=${payment.amount.toFixed(2)}&cu=INR&tn=${plain(payment.note)}`
  );
}

/**
 * Who gets the money from a payment QR code, out of everything read from a picture. The rest of the link has to go: a
 * shop's code is signed as a whole, and UPI apps must refuse it once the fee is added.
 */
export function readUpiCode(texts: string[]): { upiId: string; payeeName: string } {
  if (texts.length === 0) {
    throw new ConvexError('We couldn’t find a QR code in that picture. Try a screenshot from your UPI app.');
  }
  const codes = texts
    .filter((text) => /^upi:\/\/pay\/?\?/i.test(text))
    .map((link) => new URLSearchParams(link.slice(link.indexOf('?'))));
  if (codes.length === 0) {
    throw new ConvexError('That isn’t a UPI QR code. Use the one from Google Pay, PhonePe or Paytm.');
  }
  const [params] = codes;
  if (codes.some((code) => code.get('pa') !== params.get('pa'))) {
    throw new ConvexError('That picture has more than one UPI QR code. Crop it to the one you want.');
  }
  // The ID in a shop's bill may only work for that one payment. An amount alone is somebody's own code for a set sum.
  if (params.get('am') && params.get('tr')) {
    throw new ConvexError('That QR code is for a single bill. Use the one people always scan to pay you.');
  }
  const upiId = params.get('pa')?.trim() ?? '';
  if (!isUpiId(upiId)) throw new ConvexError('That QR code has no UPI ID in it. Type your UPI ID instead.');
  const payeeName = params.get('pn')?.trim() ?? '';
  return { upiId, payeeName: [...payeeName].slice(0, LIMITS.name).join('') };
}

/** A QR code as a PNG data URL. UPI apps can read one saved to the gallery, but not an SVG. */
export function qrPng(text: string): string {
  const { data, size } = encode(text, { ecc: 'M', border: 3 });
  const scale = 12;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size * scale;
  const context = canvas.getContext('2d');
  if (!context) return '';
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#0a1b3d';
  data.forEach((row, y) => row.forEach((dark, x) => dark && context.fillRect(x * scale, y * scale, scale, scale)));
  return canvas.toDataURL('image/png');
}
