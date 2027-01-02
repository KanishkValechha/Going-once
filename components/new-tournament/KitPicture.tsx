import { Crest } from '@/components/kit/Crest';
import { KitProvider } from '@/components/kit/KitProvider';
import { Shirt } from '@/components/kit/Shirt';
import { lineFit, nameFit } from '@/helpers/fit';
import type { Kit } from '@/helpers/kit';

/** The page players open, wearing what the name and the logo make of it. */
export function KitPicture({ kit }: { kit: Kit }) {
  return (
    <div className="w-full self-center">
      <KitProvider
        kit={kit}
        className="mx-auto w-52 overflow-hidden rounded-3xl border-[5px] border-white bg-white short:hidden lg:w-80 lg:border-6"
      >
        <div className="court px-4 pt-13 pb-6 text-center lg:pt-20 lg:pb-10">
          <Shirt collar="w-28! lg:w-44!" />
          <Crest size="4rem" most={1.9} className="mx-auto lg:scale-125" />
          <div className="@container mt-2.5 lg:mt-6">
            <p
              style={{ ...nameFit(kit.name), ...lineFit(kit.name) }}
              className="display line-clamp-3 text-[min(1.25rem,var(--name-fit))] leading-[1.1] lg:text-[min(1.75rem,var(--name-fit))]"
            >
              {kit.name}
            </p>
          </div>
        </div>
        <div aria-hidden className="space-y-2.5 p-5 max-lg:hidden">
          <span className="block h-3 w-24 rounded-full bg-surface-2" />
          <span className="block h-9 rounded-lg border border-border" />
          <span className="block h-3 w-28 rounded-full bg-surface-2" />
          <span className="block h-9 rounded-lg border border-border" />
        </div>
      </KitProvider>
    </div>
  );
}
