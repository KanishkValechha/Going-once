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
  ['Cup ⚽️', 'Cup'],
  ['👨\u200d👩\u200d👧 Cup', 'Cup'],
  ['⚽️', ''],
])('%s makes a safe file name', (name, expected) => {
  expect(safeFileName(name)).toBe(expected);
});

test('a long name still fits once it is stored as bytes', () => {
  expect(new TextEncoder().encode(safeFileName('क'.repeat(200))).length).toBe(210);
});

test.each(['कि', 'क्ष', '𑄌'])('a long name is never cut inside %s', (letter) => {
  expect(safeFileName('A'.repeat(69) + letter)).toBe('A'.repeat(69));
});
