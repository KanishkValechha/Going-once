import { toHex, toLch, type Lch, type Rgb } from '@/helpers/color';

export type Pixels = { data: Uint8ClampedArray; width: number; height: number };
type Box = { x: number; y: number; width: number; height: number };

/** How far a colour may be from the background and still count as the same. A JPEG never keeps a flat colour quite flat. */
const EDGE_NOISE = 26;
const FLOOD_NOISE = 34;
/** Solid enough to be part of the logo. */
const SOLID = 128;
/** Smaller than this part of the picture is dirt: a JPEG leaves some around a logo, and the white edge would circle it. */
const SPECK = 1 / 25_000;

const rgbAt = (data: Uint8ClampedArray, i: number): Rgb => [data[i], data[i + 1], data[i + 2]];
const isNear = (data: Uint8ClampedArray, i: number, color: Rgb, noise: number) =>
  color.every((channel, c) => Math.abs(data[i + c] - channel) <= noise);

/** Where each pixel along the edge of the picture is in its data. */
function edgeOf({ width, height }: Pixels) {
  const edge: number[] = [];
  for (let x = 0; x < width; x++) edge.push(x * 4, ((height - 1) * width + x) * 4);
  for (let y = 0; y < height; y++) edge.push(y * width * 4, (y * width + width - 1) * 4);
  return edge;
}

const isSeeThrough = (data: Uint8ClampedArray, i: number) => data[i + 3] < 32;

/** The flat colour around a logo. Null if there is none, as in a photo or around a logo that is already cut out. */
function backgroundOf(pixels: Pixels): Rgb | null {
  const { data } = pixels;
  const edge = edgeOf(pixels);
  if (edge.some((i) => isSeeThrough(data, i))) return null;
  const middle = [0, 1, 2].map((c) => edge.map((i) => data[i + c]).sort((a, b) => a - b)[edge.length >> 1]) as Rgb;
  const flat = edge.filter((i) => isNear(data, i, middle, EDGE_NOISE)).length;
  return flat / edge.length > 0.9 ? middle : null;
}

/** Makes the background see-through, coming in from the edges so that the same colour inside the logo stays. */
function clearBackground(pixels: Pixels, color: Rgb) {
  const { data, width, height } = pixels;
  const todo = edgeOf(pixels).map((i) => i / 4);
  while (todo.length > 0) {
    const at = todo.pop()!;
    if (data[at * 4 + 3] === 0 || !isNear(data, at * 4, color, FLOOD_NOISE)) continue;
    data[at * 4 + 3] = 0;
    const x = at % width;
    if (x > 0) todo.push(at - 1);
    if (x < width - 1) todo.push(at + 1);
    if (at >= width) todo.push(at - width);
    if (at < width * (height - 1)) todo.push(at + width);
  }
}

/** Clears what stands alone and is too small to be part of the logo. */
function clearSpecks({ data, width, height }: Pixels) {
  const isFound = new Uint8Array(width * height);
  let piece: number[] = [];
  const add = (at: number) => {
    if (isFound[at] || data[at * 4 + 3] === 0) return;
    isFound[at] = 1;
    piece.push(at);
  };
  for (let start = 0; start < isFound.length; start++) {
    add(start);
    if (piece.length === 0) continue;
    // It grows while this goes through it, until nothing else touches it.
    for (const at of piece) {
      const x = at % width;
      if (x > 0) add(at - 1);
      if (x < width - 1) add(at + 1);
      if (at >= width) add(at - width);
      if (at < width * (height - 1)) add(at + width);
    }
    if (piece.length < isFound.length * SPECK) for (const at of piece) data[at * 4 + 3] = 0;
    piece = [];
  }
}

/**
 * Whether a picture is a square of one colour with see-through letters in it: without that colour, nothing but dirt is
 * `left`. The square is the logo then, not its background.
 */
function isStencil(original: Uint8ClampedArray, left: Uint8ClampedArray, color: Rgb) {
  let hasHoles = false;
  let others = 0;
  for (let i = 0; i < original.length; i += 4) {
    if (left[i + 3] >= SOLID && !isNear(left, i, color, FLOOD_NOISE)) others++;
    hasHoles ||= isSeeThrough(original, i);
  }
  return hasHoles && others < (original.length / 4) * SPECK;
}

/** The part of the picture with something in it, or null if it is empty. */
function boxOf({ data, width, height }: Pixels): Box | null {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 40) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** Plenty to tell the colours of a logo by. Looking at every pixel would hold up a cheap phone. */
const SAMPLES = 20_000;

/** The colours of solid pixels spread over the logo. Each row and column of them is shifted, so no stripe hides in between. */
function sampleColors({ data, width }: Pixels, box: Box) {
  const gap = Math.ceil(Math.sqrt((box.width * box.height) / SAMPLES));
  const colors: Lch[] = [];
  for (let row = 0; row * gap < box.height; row++) {
    for (let column = 0; column * gap < box.width; column++) {
      const x = column * gap + (row % gap);
      const y = row * gap + (column % gap);
      if (x >= box.width || y >= box.height) continue;
      const i = ((box.y + y) * width + box.x + x) * 4;
      if (data[i + 3] >= SOLID) colors.push(toLch(rgbAt(data, i)));
    }
  }
  return colors;
}

const HUES = 24;
const isColorful = ({ light, chroma }: Lch) => chroma >= 0.055 && light >= 0.16 && light <= 0.96;
const hueApart = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/** The colours in a picture, strongest first. Each is the average of what is close to it, weighed by how colourful that is. */
function colorsIn(all: Lch[]) {
  const groups = Array.from({ length: HUES }, () => ({ weight: 0, light: 0, chroma: 0, x: 0, y: 0 }));
  for (const { light, chroma, hue } of all.filter(isColorful)) {
    const group = groups[Math.floor((hue / 360) * HUES) % HUES];
    group.weight += chroma;
    group.light += light * chroma;
    group.chroma += chroma * chroma;
    group.x += Math.cos((hue * Math.PI) / 180) * chroma;
    group.y += Math.sin((hue * Math.PI) / 180) * chroma;
  }
  return groups
    .map(({ weight, light, chroma, x, y }, i) => ({
      light: light / weight,
      chroma: chroma / weight,
      hue: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360,
      weight,
      // To a person, the hues right beside it are the same colour.
      strength: weight + 0.6 * (groups[(i + 1) % HUES].weight + groups[(i + HUES - 1) % HUES].weight),
    }))
    .filter(({ weight }) => weight > 0)
    .sort((a, b) => b.strength - a.strength);
}

/** What is left of a logo after its background is gone, and the colours a kit takes from it. */
export type CutOut = {
  box: Box;
  color?: string;
  trim?: string;
  /** White all over, so it disappears on white. */
  isWhite: boolean;
};

/** Clears the background of a logo in place. Null if there is nothing in the picture. */
export function cutOut(pixels: Pixels): CutOut | null {
  let background = backgroundOf(pixels);
  if (background) {
    const original = pixels.data.slice();
    clearBackground(pixels, background);
    clearSpecks(pixels);
    if (isStencil(original, pixels.data, background)) {
      pixels.data.set(original);
      background = null;
    }
  }
  const box = boxOf(pixels);
  if (!box) return null;

  const all = sampleColors(pixels, box);
  const colors = colorsIn(all);
  // A logo on a coloured square is known by that square.
  const own = background && toLch(background);
  const isOwnColor = own !== null && own.chroma > 0.05 && own.light < 0.91;
  const hasColor = all.filter(isColorful).length / all.length > 0.04;
  const main = isOwnColor ? own : hasColor ? colors[0] : undefined;
  const second =
    main && colors.find(({ hue, strength }) => hueApart(hue, main.hue) > 35 && strength > colors[0].strength * 0.12);
  return {
    box,
    color: main && toHex(main),
    trim: second && toHex(second),
    isWhite: all.filter(({ light, chroma }) => light > 0.9 && chroma < 0.04).length / all.length > 0.6,
  };
}
