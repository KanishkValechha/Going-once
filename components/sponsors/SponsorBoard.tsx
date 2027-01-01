import type { Sponsor } from '@/components/sponsors/SponsorsProvider';
import { nameFit } from '@/helpers/fit';
import { cn } from '@/lib/utils';

/** One board: the whole logo on its own background colour. Until there is a logo, the name on white. */
export function SponsorBoard({
  sponsor: { name, isTitle, logoUrl, logoColor = '#ffffff' },
  className,
}: {
  sponsor: Omit<Sponsor, '_id' | 'logoRatio'>;
  className?: string;
}) {
  return (
    <div
      style={{ backgroundColor: logoColor }}
      className={cn(
        'flex size-full items-center justify-center overflow-hidden [container-type:size]',
        isTitle ? 'px-4 pt-1.5 pb-2.5' : 'px-[9%]',
        className,
      )}
    >
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={name}
          className={cn('w-full object-contain', isTitle ? 'h-full' : 'h-[62%] lg:h-1/2')}
        />
      ) : (
        <p style={nameFit(name)} className="heading text-center text-[min(2.5rem,30cqh,calc(var(--name-fit)*0.8))]">
          {name}
        </p>
      )}
    </div>
  );
}
