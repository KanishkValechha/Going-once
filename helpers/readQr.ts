import { ConvexError } from 'convex/values';

/** A code in a blurry or grainy photo can often be read at only one of these sizes. */
const SIDES = [1600, 1000, 600];

/** The text of every QR code in a picture. It is read right here, because Safari and Firefox can't do it by themselves. */
export async function readQrCodes(file: File): Promise<string[]> {
  const [{ prepareZXingModule, readBarcodes }, image] = await Promise.all([
    import('zxing-wasm/reader'),
    createImageBitmap(file).catch(() => {
      throw new ConvexError('That picture couldn’t be opened. Try a screenshot from your UPI app.');
    }),
  ]);
  // Its own default is to download this from somebody else's server.
  const reader = new URL('zxing-wasm/reader/zxing_reader.wasm', import.meta.url).href;
  prepareZXingModule({ overrides: { locateFile: () => reader } });

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas is not available');
  for (const side of SIDES) {
    const scale = Math.min(1, side / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    // Clear areas would turn black, like the code itself.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const codes = await readBarcodes(pixels, { formats: ['QRCode'], textMode: 'Plain' });
    if (codes.length > 0) return codes.map(({ text }) => text);
  }
  return [];
}
