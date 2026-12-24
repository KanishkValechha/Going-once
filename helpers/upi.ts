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
