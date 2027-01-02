import type { CSSProperties } from 'react';

/** Shrinks a stage-size number as it grows, so 12,500 fits where 900 did. Multiply the font size by `--fit`. */
export function figureFit(text: string): CSSProperties {
  const fit = text.length <= 5 ? 1 : text.length === 6 ? 0.78 : text.length === 7 ? 0.66 : 0.52;
  return { '--fit': fit } as CSSProperties;
}

/** Width of one character in `.display`, in ems, rounded up from the font's own measurements. */
function charWidth(c: string): number {
  if (/[WMwm]/.test(c)) return 1.2;
  if (/[ANG&]/.test(c)) return 0.95;
  if (/[ijlI.,'’]/.test(c)) return 0.37;
  if (/[ftF-]/.test(c)) return 0.62;
  // Anything outside plain Latin gets extra room, because it isn't measured.
  return /[\u0000-\u024f]/.test(c) ? 0.83 : 1.2;
}

/** Roughly how wide some text is on one line of `.display`, in ems. */
export const nameWidth = (text: string) => [...text].reduce((sum, c) => sum + charWidth(c), 0);

/** Urdu to Malayalam, Santali, Manipuri and Chakma. Their marks reach past the top and bottom of a line made for English. */
const hasTallLetters = (text: string) =>
  /[\u0600-\u0dff\u1c50-\u1c7f\uaae0-\uaaff\uabc0-\uabff\u{11100}-\u{1114f}]/u.test(text);

/** For a name that is cut off after a few lines. Gives Indian letters a taller line, or their marks are cut off too. */
export const lineFit = (name: string): CSSProperties | undefined =>
  hasTallLetters(name) ? { lineHeight: 1.6 } : undefined;

/**
 * Keeps a name in `.display` from ever breaking inside a word. Put the name in
 * an `@container` and cap its size: `text-[min(9rem,var(--name-fit))]`.
 * `--line-fit` is the size that puts the whole name on one line. Indian names get
 * a taller line, so their marks stay clear of the words above and below.
 */
export function nameFit(name: string): CSSProperties {
  const longest = Math.max(1, ...name.split(/\s+/).map(nameWidth));
  return {
    '--name-fit': `calc(98cqi / ${longest.toFixed(2)})`,
    '--line-fit': `calc(98cqi / ${Math.max(1, nameWidth(name)).toFixed(2)})`,
    ...(hasTallLetters(name) && { lineHeight: 1.4 }),
  } as CSSProperties;
}
