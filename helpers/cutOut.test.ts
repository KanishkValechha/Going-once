import { expect, test } from 'vitest';
import { fromHex, toLch } from '@/helpers/color';
import { cutOut, type Pixels } from '@/helpers/cutOut';

const COLORS: Record<string, number[]> = {
  '.': [0, 0, 0, 0],
  'w': [255, 255, 255, 255],
  'k': [12, 12, 14, 255],
  'r': [200, 20, 30, 255],
  'g': [10, 120, 60, 255],
  'y': [255, 196, 0, 255],
};

/** One letter for each pixel. Each row is as long as the first. */
function draw(rows: string[]): Pixels {
  const data = new Uint8ClampedArray(rows.flatMap((row) => [...row].flatMap((letter) => COLORS[letter])));
  return { data, width: rows[0].length, height: rows.length };
}
const isClear = ({ data, width }: Pixels, x: number, y: number) => data[(y * width + x) * 4 + 3] === 0;
const hueOf = (color: string | undefined) => Math.round(toLch(fromHex(color!)).hue);

test('clears the white around a logo and keeps the white inside it', () => {
  const pixels = draw(['wwwwwww', 'wrrrrrw', 'wrwwwrw', 'wrrrrrw', 'wwwwwww']);
  const found = cutOut(pixels)!;
  expect(found).toMatchObject({ box: { x: 1, y: 1, width: 5, height: 3 }, isWhite: false });
  expect(isClear(pixels, 0, 0)).toBe(true);
  expect(isClear(pixels, 3, 2)).toBe(false);
  expect(hueOf(found.color)).toBe(hueOf('#c8141e'));
});

test('clears the white around a logo that has a hole in it', () => {
  const pixels = draw(['wwwwwww', 'wrrrrrw', 'wrr.rrw', 'wrrrrrw', 'wwwwwww']);
  expect(cutOut(pixels)).toMatchObject({ box: { x: 1, y: 1, width: 5, height: 3 } });
});

test('keeps a square that is the logo itself, with letters cut out of it', () => {
  const row = (middle: string) => 'r'.repeat(100) + middle + 'r'.repeat(100);
  const edge = Array<string>(12).fill(row('r'.repeat(50)));
  // An O, with the middle that it leaves standing.
  const letter = [
    ...Array<string>(20).fill(row('.'.repeat(50))),
    ...Array<string>(60).fill(row('.'.repeat(20) + 'r'.repeat(10) + '.'.repeat(20))),
    row('.'.repeat(50)),
  ];
  const pixels = draw([...edge, ...letter, ...edge]);
  // Specks of dirt don't change that, on the square or on the middle of the O.
  for (const x of [20, 125, 220]) pixels.data.set(COLORS.g, (40 * 250 + x) * 4);
  const found = cutOut(pixels)!;
  expect(found.box).toEqual({ x: 0, y: 0, width: 250, height: 105 });
  expect(hueOf(found.color)).toBe(hueOf('#c8141e'));
});

test('ignores the noise a photo app leaves in the white', () => {
  const pixels = draw(['wwwwww', 'wwggww', 'wwggww', 'wwwwww']);
  pixels.data.set([244, 250, 241], 4);
  expect(cutOut(pixels)).toMatchObject({ box: { x: 2, y: 1, width: 2, height: 2 } });
});

test('clears a speck of dirt beside the logo', () => {
  const row = (letter: string) => 'w'.repeat(100) + letter.repeat(50) + 'w'.repeat(100);
  const pixels = draw([...Array<string>(50).fill(row('w')), ...Array<string>(50).fill(row('g')), row('w')]);
  pixels.data.set(COLORS.r, (20 * 250 + 20) * 4);
  expect(cutOut(pixels)!.box).toEqual({ x: 100, y: 50, width: 50, height: 50 });
});

test('takes the colour of the square a logo sits on', () => {
  expect(hueOf(cutOut(draw(['yyyyy', 'ykkky', 'ykrky', 'yyyyy']))!.color)).toBe(hueOf('#ffc400'));
});

test('finds a second colour only when there is clearly one', () => {
  expect(hueOf(cutOut(draw(['......', '.rrrg.', '.rrrg.', '......']))!.trim)).toBe(hueOf('#0a783c'));
  expect(cutOut(draw(['....', '.rr.', '....']))!.trim).toBeUndefined();
});

test('finds the colour of a large logo with fine stripes', () => {
  const upright = draw(Array<string>(700).fill('wrrrr'.repeat(140)));
  const flat = draw([...'wrrrr'.repeat(140)].map((letter) => letter.repeat(700)));
  for (const pixels of [upright, flat]) {
    const found = cutOut(pixels)!;
    expect(found.isWhite).toBe(false);
    expect(hueOf(found.color)).toBe(hueOf('#c8141e'));
  }
});

test('black and white logos have no colour, and white ones say so', () => {
  const black = cutOut(draw(['wwww', 'wkkw', 'wwww']))!;
  expect(black).toMatchObject({ isWhite: false });
  expect(black.color).toBeUndefined();
  expect(cutOut(draw(['....', '.ww.', '....']))).toMatchObject({ isWhite: true });
});

test('leaves a photo whole', () => {
  const rows = ['rgykrg', 'kyrgky', 'gkyrgk', 'ykgrky'];
  expect(cutOut(draw(rows))!.box).toEqual({ x: 0, y: 0, width: 6, height: 4 });
});

test('a picture with nothing in it is no logo', () => {
  expect(cutOut(draw(['www', 'www', 'www']))).toBeNull();
  expect(cutOut(draw(['...', '...']))).toBeNull();
});
