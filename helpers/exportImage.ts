import { safeFileName } from './fileName';

/** Safari, and every browser on an iPhone. Chrome says AppleWebKit too, but only Chrome adds its own name. */
const isWebKit = () => /AppleWebKit/.test(navigator.userAgent) && !/Chrome\//.test(navigator.userAgent);

/**
 * Draw a DOM node as a PNG, at twice its size so it stays sharp when shared.
 * `size` sets the picture's size in pixels instead. `kind` ends the file name, after the tournament's name.
 */
export async function nodeToPng(
  node: HTMLElement,
  tournamentName: string,
  kind: string,
  size?: { width: number; height: number },
): Promise<File> {
  // Few people save a picture, so the code for it waits until someone does.
  const [{ toBlob }] = await Promise.all([import('html-to-image'), document.fonts.ready]);
  const options = {
    ...(size ? { pixelRatio: 1, canvasWidth: size.width, canvasHeight: size.height } : { pixelRatio: 2 }),
    // WebKit folds these into a `corner` style it can't read back, which squares off every rounded corner.
    // Chrome leaves out variables, and the 1 in the logo takes its yellow from one.
    includeStyleProperties: [...getComputedStyle(node), '--ball'].filter((p) => !p.startsWith('corner-')),
  };
  // WebKit draws before the logos inside are ready. By the second time they are.
  if (isWebKit()) await toBlob(node, options);
  const blob = await toBlob(node, options);
  if (!blob) throw new Error('The browser made no image');
  return new File([blob], `${safeFileName(tournamentName) || 'going-once'}-${kind}.png`, { type: 'image/png' });
}

export function downloadFile(file: File) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  // Safari still needs the address for a moment after the click.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export async function downloadNodeAsPng(node: HTMLElement, tournamentName: string, kind: string) {
  downloadFile(await nodeToPng(node, tournamentName, kind));
}
