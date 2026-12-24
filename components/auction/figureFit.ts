import type { CSSProperties } from 'react';

/** Shrinks a stage-size number as it grows, so 12,500 fits where 900 did. Multiply the font size by `--fit`. */
export function figureFit(text: string): CSSProperties {
  const fit = text.length <= 5 ? 1 : text.length === 6 ? 0.78 : text.length === 7 ? 0.66 : 0.52;
  return { '--fit': fit } as CSSProperties;
}
