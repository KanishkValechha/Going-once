import { encode } from 'uqr';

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
