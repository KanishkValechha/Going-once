import type { Sponsor } from '@/components/sponsors/SponsorsProvider';
import { LOGO_BYTES } from '@/convex/lib/sponsors';

/** Big enough to stay sharp on a projector. */
const MAX_SIDE = 1000;
/** How far from the background a colour may be and still count as empty. A JPEG never keeps a flat colour quite flat. */
const NOISE = 16;
const WHITE = [255, 255, 255];
const INK = [10, 27, 61];
/** White and dark both stand out on this one. */
const SLATE = [113, 125, 148];

type Pixels = { data: Uint8ClampedArray; width: number; height: number };

const isNear = (data: Uint8ClampedArray, i: number, color: number[]) =>
  color.every((channel, c) => Math.abs(data[i + c] - channel) <= NOISE);

/** How bright a colour looks, from 0 to 1, as contrast between colours is measured. */
function luminance([red, green, blue]: Iterable<number>) {
  const [r, g, b] = [red, green, blue].map((channel) => (channel / 255) ** 2.2);
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

/** Anything darker than this has a contrast below 2 on ink, so it is hard to make out there. */
const LOST_ON_INK = 0.07;

/**
 * What to put behind a see-through logo: white, unless it has white parts that would disappear on it. Null if it isn't
 * see-through. Only the parts next to the empty space count, because white words on a red badge are safe.
 */
export function backing({ data }: Pixels) {
  const isClear = (i: number) => data[i + 3] < 32;
  const isWhite = (i: number) => data[i + 3] >= 128 && isNear(data, i, WHITE);
  let outline = 0;
  let white = 0;
  let dark = 0;
  let hasClear = false;
  for (let i = 0; i < data.length; i += 4) {
    if (isClear(i)) hasClear = true;
    // Three pixels away, past the soft edge of a shape.
    if (data[i + 3] < 128 || !(isClear(i - 12) || isClear(i + 12))) continue;
    outline++;
    // One white pixel by itself is what is left of a white background that somebody cut away.
    if (isWhite(i) && (isWhite(i - 4) || isWhite(i + 4))) white++;
    if (luminance(data.subarray(i, i + 3)) < LOST_ON_INK) dark++;
  }
  if (!hasClear) return null;
  // Small words beside a big mark are a small share of the outline. Less than this is a stray pixel.
  const few = outline * 0.01;
  if (white <= few) return WHITE;
  return dark > few ? SLATE : INK;
}

/**
 * The colour along the edge of a picture, and whether nearly all of the edge has it. It does around a logo. Around a
 * photo it doesn't, and the colour is only the closest match.
 */
export function edgeColor({ data, width, height }: Pixels) {
  const edge: number[] = [];
  for (let x = 0; x < width; x++) edge.push(x * 4, ((height - 1) * width + x) * 4);
  for (let y = 0; y < height; y++) edge.push(y * width * 4, (y * width + width - 1) * 4);
  const middle = [0, 1, 2].map((c) => edge.map((i) => data[i + c]).sort((a, b) => a - b)[edge.length >> 1]);
  const color = middle.every((channel) => channel >= 255 - NOISE) ? WHITE : middle;
  return { color, isFlat: edge.filter((i) => isNear(data, i, color)).length / edge.length > 0.9 };
}

/** Makes an almost flat background really flat, and finds the part of the picture that isn't background. */
export function cleanBackground({ data, width, height }: Pixels, color: number[]) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (isNear(data, i, color)) {
        data.set(color, i);
        continue;
      }
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      bottom = y;
    }
  }
  // A picture of one colour is left alone.
  return right < 0
    ? { x: 0, y: 0, width, height }
    : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

const hex = (color: number[]) => `#${color.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;

/** Whether white words are easier to read on this colour than dark ones. */
export function isDark(color: string) {
  const [red, green, blue] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return red * 0.299 + green * 0.587 + blue * 0.114 < 150;
}

/** The space around a logo that brings its own background colour, in `em`. */
const PADDING = 0.6;

/**
 * How large to draw a logo on white, in `em`. Wide and tall logos get about the same area, so no sponsor looks bigger
 * than another. One with its own background colour keeps it, as a card. `box` is the most room it may take.
 */
export function fitLogo(
  { logoUrl, logoColor = '#ffffff', logoRatio = 1 }: Pick<Sponsor, 'logoUrl' | 'logoColor' | 'logoRatio'>,
  box: [width: number, height: number],
) {
  if (!logoUrl) return { width: box[0], height: box[1], padding: 0 };
  const padding = logoColor === '#ffffff' ? 0 : PADDING;
  const [most, tallest] = box.map((side) => side - padding * 2);
  const width = Math.min(Math.sqrt(most * tallest * 0.55 * logoRatio), most, tallest * logoRatio);
  return { width: width + padding * 2, height: width / logoRatio + padding * 2, padding };
}

/**
 * Turns whatever file a sponsor sent into a JPEG without the empty space around the logo, and says which colour the
 * rest of their board should be and what shape the logo is.
 */
export async function prepareLogo(file: File): Promise<{ file: File; color: string; ratio: number }> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const side = Math.max(image.naturalWidth, image.naturalHeight);
    if (side === 0) throw new Error('The picture has no size');
    // An SVG stays sharp at any size, so a small one is drawn large.
    const scale = file.type === 'image/svg+xml' ? MAX_SIDE / side : Math.min(1, MAX_SIDE / side);
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(image, 0, 0, width, height);
    const behind = backing(context.getImageData(0, 0, width, height));
    if (behind) {
      context.globalCompositeOperation = 'destination-over';
      context.fillStyle = hex(behind);
      context.fillRect(0, 0, width, height);
    }

    const pixels = context.getImageData(0, 0, width, height);
    const { color, isFlat } = behind ? { color: behind, isFlat: true } : edgeColor(pixels);
    const box = isFlat ? cleanBackground(pixels, color) : { x: 0, y: 0, width, height };
    context.putImageData(pixels, 0, 0);
    const trimmed = document.createElement('canvas');
    trimmed.width = box.width;
    trimmed.height = box.height;
    trimmed.getContext('2d')!.drawImage(canvas, -box.x, -box.y);
    const blob = await new Promise<Blob | null>((resolve) => trimmed.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob || blob.size > LOGO_BYTES) throw new Error('The logo is too large');
    return {
      file: new File([blob], 'logo.jpg', { type: 'image/jpeg' }),
      color: hex(color),
      ratio: box.width / box.height,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
