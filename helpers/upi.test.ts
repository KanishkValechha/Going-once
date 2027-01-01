import { expect, test } from 'vitest';
import { buildUpiUri, readUpiCode } from './upi';

test('payment link survives stylised and emoji names', () => {
  const uri = buildUpiUri({
    upiId: 'a@bank',
    payeeName: '\u{1F3CF}',
    amount: 99.5,
    note: 'x' + '\u{1D400}'.repeat(60),
  });
  expect(uri).toContain('am=99.50');
  expect(uri).not.toContain('pn=&');
});

test('takes the UPI ID and name out of a payment code, whatever else is in the picture', () => {
  const personal = 'upi://pay?pa=city.club@examplebank&pn=City%20Club&aid=uGICAgDemo&cu=INR';
  expect(readUpiCode(['https://example.com', personal])).toEqual({
    upiId: 'city.club@examplebank',
    payeeName: 'City Club',
  });
  // Some apps write it their own way.
  expect(readUpiCode(['UPI://PAY/?pn=City+Club&pa=city.club%40examplebank'])).toEqual({
    upiId: 'city.club@examplebank',
    payeeName: 'City Club',
  });
  // Their own code with an amount set, twice in the picture.
  const withAmount = 'upi://pay?pa=city.club@examplebank&am=450.00&cu=INR';
  expect(readUpiCode([withAmount, withAmount])).toEqual({ upiId: 'city.club@examplebank', payeeName: '' });
});

test('a signed shop code gives a link without its signature, which would no longer match', () => {
  const shop =
    'upi://pay?pa=shop.demo@examplebank&pn=Demo%20Shop&mc=5941&mode=02&orgid=159761&tr=STICKER1&sign=MEUCIQ==';
  const uri = buildUpiUri({ ...readUpiCode([shop]), amount: 200, note: 'Cup entry' });
  expect(uri).toBe('upi://pay?pa=shop.demo@examplebank&pn=Demo%20Shop&am=200.00&cu=INR&tn=Cup%20entry');
});

test.each([
  ['a picture without a code', [], 'couldn’t find a QR code'],
  ['a website', ['https://example.com/pay?pa=city.club@examplebank'], 'isn’t a UPI QR code'],
  ['another UPI link', ['upi://mandate?pa=city.club@examplebank'], 'isn’t a UPI QR code'],
  ['a code without an ID', ['upi://pay?pn=City%20Club'], 'no UPI ID'],
  ['an ID nobody could pay', ['upi://pay?pa=9000000000&pn=City'], 'no UPI ID'],
  ['two people', ['upi://pay?pa=one@examplebank', 'upi://pay?pa=two@examplebank'], 'more than one'],
  ['one bill', ['upi://pay?pa=shop.demo@examplebank&pn=Demo&am=450.00&tr=BILL77'], 'single bill'],
])('refuses %s', (_, texts, message) => {
  expect(() => readUpiCode(texts)).toThrow(message);
});
