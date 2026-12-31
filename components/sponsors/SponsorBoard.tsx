import type { Sponsor } from '@/components/sponsors/SponsorsProvider';
import { nameFit } from '@/helpers/fit';
import { isDark } from '@/helpers/logo';
import { cn } from '@/lib/utils';

/** One board: the whole logo on its own background colour. Until there is a logo, the name on white. */
export function SponsorBoard({
  sponsor: { name, isTitle, logoUrl, logoColor = '#ffffff' },
  label,
  className,
}: {
  sponsor: Omit<Sponsor, '_id' | 'logoRatio'>;
  /** What they are, at the start of the board. The logo stays in the middle. */
  label?: string;
  className?: string;
}) {
  return (
    <div
      style={{ backgroundColor: logoColor }}
      className={cn(
        'relative flex size-full items-center justify-center overflow-hidden [container-type:size]',
        isDark(logoColor) ? 'text-white' : 'text-ink',
        className,
      )}
    >
      {label && (
        <p className="absolute left-4 w-min text-[0.8125rem] leading-tight font-semibold opacity-80 sm:left-6 lg:left-[min(1.5rem,5cqw)] lg:text-[min(1.125rem,17cqh)] tv:left-[min(2.5rem,5cqw)]">
          {label}
        </p>
      )}
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={name}
          className={cn('object-contain', isTitle ? 'h-[80%] w-[calc(100%-11rem)] lg:w-[56%]' : 'h-[62%] w-[82%]')}
        />
      ) : (
        <p
          style={nameFit(name)}
          className={cn(
            'heading text-center text-[min(2.5rem,30cqh,calc(var(--name-fit)*0.8))]',
            isTitle ? 'px-[22%]' : 'px-[8%]',
          )}
        >
          {name}
        </p>
      )}
    </div>
  );
}
