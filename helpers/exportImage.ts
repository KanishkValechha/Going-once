import { toBlob } from 'html-to-image';

/** Draw a DOM node as a PNG at twice its size, so it stays sharp when shared. */
export async function nodeToPng(node: HTMLElement, name: string): Promise<File> {
  await document.fonts.ready;
  const blob = await toBlob(node, { pixelRatio: 2 });
  if (!blob) throw new Error('Could not make the image. Try again.');
  return new File([blob], `${name.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'going-once'}.png`, {
    type: 'image/png',
  });
}

export function downloadFile(file: File) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  // Safari still needs the address for a moment after the click.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export async function downloadNodeAsPng(node: HTMLElement, name: string) {
  downloadFile(await nodeToPng(node, name));
}
