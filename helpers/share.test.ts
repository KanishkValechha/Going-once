import { expect, test, vi } from 'vitest';
import { messageOf, shareLinks, shareRegistration } from '@/helpers/share';

vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

test('the registration invite says the fee and deadline, and carries the sign-up link', () => {
  const free = shareRegistration({ name: 'Cup', token: 'rf_1' });
  expect(messageOf(free)).toBe('Cup\nSign up to play.\n\nFree entry\n\nRegister here, no sign-in:');

  const paid = shareRegistration({ name: 'Cup', token: 'rf_1', feeAmount: 1500, closesAt: Date.now() });
  expect(paid.lines[0]).toBe('Entry fee: ₹1,500');
  expect(paid.lines[1]).toMatch(/^Closes: .+/);
  const link = new URL(shareLinks(paid).whatsapp).searchParams.get('text');
  expect(link).toContain('*Cup*');
  expect(link).toContain('https://example.com/register?token=rf_1');
});
