/** Red, green and blue, from 0 to 255. */
export type Rgb = [number, number, number];
/** A colour the way people see it (OKLCH): how light, how colourful and which hue in degrees. */
export type Lch = { light: number; chroma: number; hue: number };

const toLinear = (channel: number) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (c: number) => {
  const channel = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.round(255 * Math.min(1, Math.max(0, channel)));
};

export function toLch(rgb: Rgb): Lch {
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const red = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const yellow = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    light: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    chroma: Math.hypot(red, yellow),
    hue: ((Math.atan2(yellow, red) * 180) / Math.PI + 360) % 360,
  };
}

function toLinearRgb({ light, chroma, hue }: Lch) {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** As #rrggbb. A colour no screen can show gets less colourful, and keeps its hue. */
export function toHex(color: Lch): string {
  let chroma = color.chroma;
  while (chroma > 0 && toLinearRgb({ ...color, chroma }).some((c) => c < -0.001 || c > 1.001)) chroma -= 0.004;
  const channels = toLinearRgb({ ...color, chroma: Math.max(0, chroma) }).map(fromLinear);
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

export const fromHex = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

function luminance(hex: string) {
  const [r, g, b] = fromHex(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** How far apart two colours are to read, from 1 to 21. Small text needs 4.5. */
export function contrast(one: string, other: string) {
  const [dark, bright] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (bright + 0.05) / (dark + 0.05);
}
