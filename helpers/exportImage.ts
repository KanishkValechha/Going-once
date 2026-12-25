import { toPng } from 'html-to-image';

/** Save a DOM node as a PNG at twice its size, so it stays sharp when shared. */
export async function downloadNodeAsPng(node: HTMLElement, filename: string) {
  await document.fonts.ready;
  const link = document.createElement('a');
  link.href = await toPng(node, { pixelRatio: 2 });
  link.download = `${filename.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'going-once'}.png`;
  link.click();
}
