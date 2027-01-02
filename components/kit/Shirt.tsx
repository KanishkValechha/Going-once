import type { ReactNode } from 'react';
import { Logo, LogoMark } from '@/components/brand/Logo';
import { useKit } from '@/components/kit/KitProvider';
import type { Pattern } from '@/convex/lib/kit';
import type { Kit } from '@/helpers/kit';
import { cn } from '@/lib/utils';

/** In a box of 1000 by 640 that covers the panel, so the middle always shows. */
const PRINT: Record<Pattern, (kit: Kit) => ReactNode> = {
  // As worn over one shoulder.
  sash: ({ shade, light }) => (
    <>
      <path d="M560-40H900L420 680H80Z" fill={shade} />
      <path d="M935-40h26L481 680h-26Z" fill={light} />
    </>
  ),
  stripes: ({ shade }) => (
    <path
      d="M40-40h104v720H40ZM240-40h104v720H240ZM440-40h104v720H440ZM640-40h104v720H640ZM840-40h104v720H840Z"
      fill={shade}
    />
  ),
  hoops: ({ shade }) => (
    <path d="M-40 80h1100v84H-40ZM-40 240h1100v84H-40ZM-40 400h1100v84H-40ZM-40 560h1100v84H-40Z" fill={shade} />
  ),
  halves: ({ shade }) => <path d="M500-40h560v720H500Z" fill={shade} />,
  chevrons: ({ shade, light }) => (
    <>
      <path d="M-40 90 500 420 1040 90V230L500 560-40 230Z" fill={shade} />
      <path d="M-40 290 500 620 1040 290V322L500 652-40 322Z" fill={light} />
    </>
  ),
};

/**
 * The tournament's shirt, behind a `.court` panel: the cloth and its pattern, the collar at the top and the hem at the
 * bottom. Going Once is on the label in the neck. Everything printed on it is a shade of one colour, so words stay easy
 * to read wherever they land.
 */
export function Shirt({ collar }: { /** Its width and place, if not the usual ones. */ collar?: string }) {
  const kit = useKit();
  return (
    <>
      <svg
        aria-hidden
        viewBox="0 0 1000 640"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 -z-10 size-full"
      >
        {PRINT[kit.pattern](kit)}
      </svg>
      <span
        aria-hidden
        style={{ backgroundImage: `radial-gradient(circle, ${kit.shade} 1.1px, transparent 1.4px)` }}
        className="pointer-events-none absolute inset-0 -z-10 bg-size-[9px_9px] opacity-45"
      />
      <Collar className={collar} />
      <span aria-hidden className="absolute inset-x-0 bottom-0 -z-10">
        <span className="block h-1.5 tv:h-2.5" style={{ background: kit.trim }} />
        <span className="block h-1 tv:h-1.5" style={{ background: kit.shade }} />
      </span>
    </>
  );
}

function Collar({ className }: { className?: string }) {
  const { cloth, shade, trim } = useKit();
  return (
    <div
      className={cn(
        '@container pointer-events-none absolute top-0 left-1/2 -z-10 w-32 -translate-x-1/2 lg:w-44 xl:w-52 tv:w-64',
        className,
      )}
    >
      <svg aria-hidden viewBox="0 0 320 126" className="block w-full">
        <path d="M0 0H320C292 74 226 126 160 126S28 74 0 0Z" fill="#fff" />
        <path d="M11 0H309C280 66 220 113 160 113S40 66 11 0Z" fill={trim} />
        <path d="M26 0H294C266 56 212 97 160 97S54 56 26 0Z" fill={shade} />
        <path d="M26 0H294C270 26 222 40 160 40S50 26 26 0Z" fill={cloth} />
      </svg>
      {/* A small collar only has room for the mark. */}
      <span className="absolute inset-x-0 top-[4%] mx-auto w-fit rounded-[3px] bg-white px-[3cqw] py-[1.5cqw] text-ink">
        <LogoMark tone="mono" className="h-[11cqw] @min-[10rem]:hidden" />
        <Logo tone="mono" className="h-[11cqw] @max-[10rem]:hidden" />
      </span>
    </div>
  );
}
