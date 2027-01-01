import { expect, test } from 'vitest';
import { contrast, toHex } from '@/helpers/color';
import { kitFor, type Kit } from '@/helpers/kit';

const BALL = '#ddf247';
const NONE = { logo: null, pattern: null };
const withLogo = (color?: string, trim?: string) =>
  kitFor('Cup', { logo: { url: 'logo.webp', ratio: 1, color, trim }, pattern: null });

/** White for names, and the yellow that marks who is in front. Scores are large, so they need less. */
function expectReadable({ cloth, shade, light }: Kit) {
  expect(contrast(cloth, '#ffffff')).toBeGreaterThanOrEqual(7.5);
  for (const printed of [cloth, shade, light]) {
    expect(contrast(printed, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(printed, BALL)).toBeGreaterThanOrEqual(4.5);
  }
}

test('a score is easy to read on a shirt in any colour', () => {
  for (let hue = 0; hue < 360; hue += 10) {
    for (const light of [0.1, 0.5, 0.95]) {
      for (const chroma of [0.06, 0.3]) expectReadable(withLogo(toHex({ light, chroma, hue })));
    }
  }
});

test('a tournament without a logo has a readable shirt from its name', () => {
  for (const name of ['Monsoon Cup', 'Sunday Premier League', 'नवयुवक कबड्डी महोत्सव', '2026', '']) {
    expectReadable(kitFor(name, NONE));
  }
});

test('next year’s cup looks like this year’s', () => {
  const now = kitFor('Monsoon Cup 2026', NONE);
  expect(kitFor('Monsoon Cup 2027', NONE)).toEqual({ ...now, name: 'Monsoon Cup 2027' });
});

test('a logo without colour keeps the colour that comes with the name', () => {
  expect(withLogo().cloth).toBe(kitFor('Cup', NONE).cloth);
});

test('a picked pattern stays, whatever the name', () => {
  for (const name of ['A', 'B', 'C']) expect(kitFor(name, { logo: null, pattern: 'halves' }).pattern).toBe('halves');
});
