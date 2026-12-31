import { describe, expect, test } from 'vitest';
import { backing, cleanBackground, edgeColor, fitLogo } from '@/helpers/logo';

const WHITE = [255, 255, 255];
const INK = [10, 27, 61];
const RED = [200, 20, 20];
const CLEAR = [0, 0, 0, 0];

/** A 10 by 10 picture of `outside`, with a block of `inside` 4 wide and 2 tall at 3, 5. */
function picture(outside: number[], inside: number[]) {
  const data = new Uint8ClampedArray(400);
  for (let i = 0; i < 100; i++) {
    const x = i % 10;
    const y = Math.floor(i / 10);
    const [red, green, blue, alpha = 255] = x >= 3 && x < 7 && y >= 5 && y < 7 ? inside : outside;
    data.set([red, green, blue, alpha], i * 4);
  }
  return { data, width: 10, height: 10 };
}

test('a white logo on nothing gets a dark board, any other one a white board', () => {
  expect(backing(picture(CLEAR, WHITE))).toEqual(INK);
  expect(backing(picture(CLEAR, RED))).toEqual(WHITE);
  expect(backing(picture(WHITE, RED))).toBeNull();
});

test('white words get a darker board beside a mark, but not inside one', () => {
  const row = (...parts: [color: number[], width: number][]) => {
    const pixels = parts.flatMap(([[red, green, blue, alpha = 255], width]) =>
      Array.from({ length: width }, () => [red, green, blue, alpha]),
    );
    return backing({ data: new Uint8ClampedArray(pixels.flat()), width: pixels.length, height: 1 });
  };
  expect(row([RED, 6], [CLEAR, 4], [WHITE, 3], [CLEAR, 4])).toEqual(INK);
  expect(row([CLEAR, 4], [RED, 5], [WHITE, 6], [RED, 5], [CLEAR, 4])).toEqual(WHITE);
  expect(row([RED, 6], [CLEAR, 4], [[...WHITE, 190], 3], [CLEAR, 4])).toEqual(INK);
  const bars = Array.from({ length: 25 }, (): [number[], number][] => [
    [INK, 2],
    [CLEAR, 4],
  ]).flat();
  const between = row(...bars, [WHITE, 2], [CLEAR, 4]);
  expect(between).not.toEqual(WHITE);
  expect(between).not.toEqual(INK);
});

test('the board takes the colour around the logo, and the empty space goes', () => {
  const pixels = picture(RED, WHITE);
  expect(edgeColor(pixels)).toEqual({ color: RED, isFlat: true });
  expect(cleanBackground(pixels, RED)).toEqual({ x: 3, y: 5, width: 4, height: 2 });
});

test('the noise a JPEG leaves around a logo counts as empty', () => {
  const pixels = picture([250, 247, 251], RED);
  const { color } = edgeColor(pixels);
  expect(color).toEqual(WHITE);
  expect(cleanBackground(pixels, color)).toEqual({ x: 3, y: 5, width: 4, height: 2 });
  expect([...pixels.data.slice(0, 3)]).toEqual(WHITE);
});

test('a photo has no flat background to cut away', () => {
  const pixels = picture(WHITE, RED);
  for (let i = 0; i < 100; i++) pixels.data.set([i * 2, 255 - i * 2, i], i * 4);
  expect(edgeColor(pixels).isFlat).toBe(false);
});

describe('fitLogo', () => {
  const box: [number, number] = [10, 5];
  const fit = (logoRatio: number, logoColor = '#ffffff') => fitLogo({ logoUrl: 'x', logoColor, logoRatio }, box);

  test('never larger than the box, and never out of shape', () => {
    for (const ratio of [0.1, 0.5, 1, 2, 5, 20])
      for (const color of ['#ffffff', '#c81414']) {
        const { width, height, padding } = fit(ratio, color);
        expect(width).toBeLessThanOrEqual(10.001);
        expect(height).toBeLessThanOrEqual(5.001);
        expect((width - padding * 2) / (height - padding * 2)).toBeCloseTo(ratio);
      }
  });

  test('a wide logo gets the same area as a narrower one', () => {
    const narrow = fit(1.5);
    const wide = fit(3);
    expect(narrow.width * narrow.height).toBeCloseTo(wide.width * wide.height);
  });
});
