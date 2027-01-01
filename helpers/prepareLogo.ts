import type { ObjectType } from 'convex/values';
import type { logoDetails } from '@/convex/lib/kit';
import { LIMITS } from '@/convex/lib/registration';
import { cutOut, type Pixels } from '@/helpers/cutOut';

/** Big enough to find the edges in, and quick on a cheap phone. */
const WORK_SIDE = 700;
/** Sharp on the sign-up page of a phone, and on the big screen's header. */
const SAVED_SIDE = 512;
/** How much of the picture's longest side the white edge takes, all around. */
const EDGE = 0.022;

/** A logo ready to save. The picture is a data URL, so it survives a reload of the questions it was added in. */
export type PreparedLogo = { image: string } & ObjectType<typeof logoDetails>;

/**
 * Turns whatever picture an organizer has into a sticker of the logo: cut out of its background, with a white edge, so
 * that it stands out on cloth of any colour. Null if the picture is empty.
 */
export async function prepareLogo(file: File): Promise<PreparedLogo | null> {
  const picture = await draw(file);
  const pixels = picture.getImageData(0, 0, picture.canvas.width, picture.canvas.height);
  const found = cutOut(pixels as Pixels);
  if (!found) return null;
  picture.putImageData(pixels, 0, 0);
  const { box, color, trim, isWhite } = found;
  const sticker = canvasOf(...stickerSize(box));
  const edge = Math.round(SAVED_SIDE * EDGE);
  const place = [edge, edge, sticker.canvas.width - edge * 2, sticker.canvas.height - edge * 2] as const;
  const from = [box.x, box.y, box.width, box.height] as const;
  // A white logo needs no edge. The cloth is always dark.
  if (!isWhite) drawEdge(sticker, edge, () => sticker.drawImage(picture.canvas, ...from, ...place));
  sticker.drawImage(picture.canvas, ...from, ...place);
  return { image: save(sticker.canvas), ratio: sticker.canvas.width / sticker.canvas.height, color, trim };
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas is not available');
  context.imageSmoothingQuality = 'high';
  return context;
}

async function draw(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const side = Math.max(image.naturalWidth, image.naturalHeight);
    if (side === 0) throw new Error('The picture has no size');
    // An SVG stays sharp at any size, so a small one is drawn large.
    const scale = file.type === 'image/svg+xml' ? WORK_SIDE / side : Math.min(1, WORK_SIDE / side);
    const context = canvasOf(image.naturalWidth * scale, image.naturalHeight * scale);
    context.drawImage(image, 0, 0, context.canvas.width, context.canvas.height);
    return context;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function stickerSize({ width, height }: { width: number; height: number }) {
  const edges = Math.round(SAVED_SIDE * EDGE) * 2;
  const scale = (SAVED_SIDE - edges) / Math.max(width, height);
  return [width * scale + edges, height * scale + edges] as const;
}

/** Draws the shape in white, a little way off in every direction. */
function drawEdge(context: CanvasRenderingContext2D, edge: number, drawShape: () => void) {
  const directions = 24;
  for (let i = 0; i < directions; i++) {
    const angle = (i / directions) * 2 * Math.PI;
    context.setTransform(1, 0, 0, 1, Math.cos(angle) * edge * 0.85, Math.sin(angle) * edge * 0.85);
    drawShape();
  }
  context.resetTransform();
  context.globalCompositeOperation = 'source-in';
  context.fillStyle = '#fff';
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
  context.globalCompositeOperation = 'source-over';
}

/** WebP is a fraction of the size. Safari can't make it, and answers with PNG. */
function save(canvas: HTMLCanvasElement): string {
  const image = canvas.toDataURL('image/webp', 0.9);
  // Four letters for every three bytes.
  if (image.length * 0.75 > LIMITS.imageBytes) throw new Error('The logo is too large');
  return image;
}

/** The picture as the server takes it. */
export async function logoToSend({ image, ...details }: PreparedLogo) {
  return { image: await (await fetch(image)).arrayBuffer(), ...details };
}
