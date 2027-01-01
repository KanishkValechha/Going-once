import type { CSSProperties } from 'react';
import type { FunctionReturnType } from 'convex/server';
import type { api } from '@/convex/_generated/api';
import { PATTERNS, type Pattern } from '@/convex/lib/kit';
import { contrast, fromHex, toHex, toLch, type Lch } from '@/helpers/color';
import { teamCode } from '@/helpers/format';

export type SavedKit = NonNullable<FunctionReturnType<typeof api.kit.live>>;

/** Everything a tournament's pages wear. */
export type Kit = {
  name: string;
  logo: Pick<NonNullable<SavedKit['logo']>, 'url' | 'ratio'> | null;
  /** What the crest says when there is no logo. */
  letters: string;
  pattern: Pattern;
  /** The cloth, the darker shade its pattern is printed in, and a lighter one. White is easy to read on all three. */
  cloth: string;
  shade: string;
  light: string;
  /** A pale one for the white part of the page. */
  tint: string;
  /** The edges of the collar and the hem. */
  trim: string;
};

/** Cloth for tournaments whose logo has no colour. None of them is near live red or ball yellow. */
const NAME_HUES = [152, 300, 20, 195, 340, 262, 50];
/** Enough for small white words on a projector in a bright hall. */
const CLOTH_CONTRAST = 7.5;

/** Dark yellow is brown, and the ball yellow digits would be lost on a bright one. */
const isYellow = ({ hue }: Lch) => hue > 62 && hue < 118;
const bright = ({ light, chroma, hue }: Lch) =>
  toHex({ light: Math.max(0.74, light), chroma: Math.max(0.1, chroma), hue });

/** The lightest cloth in this colour that keeps white words easy to read. Yellow logos get black, with yellow edges. */
function clothIn(color: Lch) {
  const chroma = isYellow(color) ? 0.02 : Math.min(0.19, Math.max(0.085, color.chroma));
  let light = isYellow(color) ? 0.24 : 0.47;
  const at = (lighter: number, share = 1) => toHex({ light: light + lighter, chroma: chroma * share, hue: color.hue });
  while (contrast(at(0), '#ffffff') < CLOTH_CONTRAST) light -= 0.01;
  return {
    cloth: at(0),
    shade: at(-0.085, 0.9),
    light: at(0.055),
    tint: toHex({ light: 0.95, chroma: 0.025, hue: color.hue }),
  };
}

/** The kit for a name and whatever the organizer has added to it. */
export function kitFor(name: string, { logo, pattern }: SavedKit): Kit {
  // The year isn't part of it, so next year's cup looks like this one.
  const letters = teamCode(name.replace(/\d+/g, ''));
  const pick = [...letters].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)!) >>> 0, 7);
  const nameHue = NAME_HUES[pick % NAME_HUES.length];
  const color = logo?.color ? toLch(fromHex(logo.color)) : null;
  return {
    name,
    logo,
    letters,
    pattern: pattern ?? PATTERNS[pick % PATTERNS.length],
    ...clothIn(color ?? { light: 0.47, chroma: 0.13, hue: nameHue }),
    trim: trimFor(color, logo?.trim, nameHue),
  };
}

function trimFor(color: Lch | null, trim: string | undefined, nameHue: number) {
  if (!color) return toHex({ light: 0.86, chroma: 0.1, hue: (nameHue + 150) % 360 });
  if (isYellow(color)) return bright(color);
  return trim ? bright(toLch(fromHex(trim))) : toHex({ light: 0.87, chroma: 0.08, hue: color.hue });
}

/** Turns everything that is court blue inside an element into the kit's own colour. */
export function kitStyle({ cloth, shade, light, tint }: Kit): CSSProperties {
  return {
    '--court': cloth,
    // Darker than the pattern, so a box on it never gets lost in a stripe.
    '--court-deep': `color-mix(in oklab, ${shade}, black 32%)`,
    '--court-line': light,
    '--court-tint': tint,
  } as CSSProperties;
}
