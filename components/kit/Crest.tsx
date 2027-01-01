import { useKit } from '@/components/kit/KitProvider';
import { cn } from '@/lib/utils';

/** How much higher than a square logo a tall one may get. */
const TALLEST = 1.15;

/**
 * The tournament's logo, or its letters on a shield until it has one. The name is always beside it, so it has no words of
 * its own. A wide logo covers about as much as a square one of this `size`, up to `most` times as wide.
 */
export function Crest({ size, most, className }: { size: string; most: number; className?: string }) {
  const { logo, letters, cloth, trim } = useKit();
  if (logo) {
    const width = Math.min(Math.sqrt(logo.ratio), most, TALLEST * logo.ratio);
    return (
      <img
        src={logo.url}
        alt=""
        style={{ width: `calc(${size} * ${width.toFixed(3)})`, aspectRatio: logo.ratio }}
        className={cn('max-w-none shrink-0', className)}
      />
    );
  }
  return (
    <svg aria-hidden viewBox="0 0 100 112" style={{ width: size }} className={cn('shrink-0', className)}>
      <path d="M50 1 97 13V60C97 86 74 102 50 111 26 102 3 86 3 60V13Z" fill="#fff" />
      <path d="M50 7 91 17.5V60C91 82 71 96 50 104.5 29 96 9 82 9 60V17.5Z" fill={cloth} />
      <path d="M50 12 86 21V60C86 79 69 91 50 99 31 91 14 79 14 60V21Z" fill="none" stroke={trim} strokeWidth="2.5" />
      <text
        x="50"
        y="56"
        textAnchor="middle"
        dominantBaseline="central"
        fill="#fff"
        fontSize={[...letters].length > 2 ? 33 : 42}
        className="figure font-black!"
      >
        {letters}
      </text>
    </svg>
  );
}
