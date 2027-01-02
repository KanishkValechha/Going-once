import { expect, test } from 'vitest';
import { safeFileName } from './fileName';

test.each([
  ['Sunday Premier League', 'Sunday-Premier-League'],
  ['मुंबई क्रिकेट लीग', 'मुंबई-क्रिकेट-लीग'],
  ['ઉત્સવ ટ્રોફી: 2027?', 'ઉત્સવ-ટ્રોફી-2027'],
  // The joiner keeps the first letter in one piece.
  ['र्\u200dयाचा चषक', 'र्\u200dयाचा-चषक'],
  ['../Cup\\"1"|<2>*', 'Cup-1-2'],
  // Windows keeps this name for itself, whatever follows the dot.
  ['CON.Cup', 'CON-Cup'],
  ['⚽️', ''],
])('%s makes a safe file name', (name, expected) => {
  expect(safeFileName(name)).toBe(expected);
});

test('a long name still fits once it is stored as bytes', () => {
  expect(new TextEncoder().encode(safeFileName('क्रिकेट '.repeat(40))).length).toBeLessThan(230);
  // Cutting between the two halves of this letter would leave half a letter.
  expect(safeFileName('A'.repeat(69) + '𑄌')).toBe('A'.repeat(69));
});
