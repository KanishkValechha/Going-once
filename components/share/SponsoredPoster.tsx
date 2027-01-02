'use client';

import { TileLines } from '@/components/brand/CourtLines';
import { Logo, LogoOne } from '@/components/brand/Logo';
import { QrCode } from '@/components/share/QrCode';
import { PosterFrame, Score, Table } from '@/components/share/SharePoster';
import { SponsorSheet } from '@/components/sponsors/SponsorSheet';
import { useSponsors } from '@/components/sponsors/SponsorsProvider';
import { TeamBib } from '@/components/teams/TeamBib';
import { LiveBadge } from '@/components/ui/badge';
import { lineFit, nameFit } from '@/helpers/fit';
import type { Champion } from '@/helpers/matches';
import type { Shareable } from '@/helpers/share';
import { cn } from '@/lib/utils';

/** The blue has room for this many scores above the sponsors. The link has the rest. */
const MAX_SCORES = 2;
/** And for this many places in each of one, two, three or four tables. */
const PLACES = [6, 5, 2, 2];

/** Two scores, four groups or a long name can need more room than the sponsors leave, so the news gets smaller. */
function shrinkToFit(news: HTMLDivElement | null) {
  if (!news) return;
  const room = news.parentElement!.clientHeight;
  news.style.transform = `scale(${Math.min(1, room / news.offsetHeight)})`;
}

/**
 * The tall picture of a tournament with sponsors. They get the lower part, on white, so the news above them is
 * shorter than in `SharePoster`. Everything stands on one centre line.
 */
export function SponsoredPoster({ share }: { share: Shareable }) {
  const { story, title, url } = share;
  // With only a title sponsor there is room for a code people can scan from further away.
  const isRoomy = useSponsors().length === 1;
  const invited = story.kind === 'link';
  return (
    <PosterFrame className="text-center">
      <div className="flex min-h-0 flex-1 flex-col items-center px-10 pt-20 pb-7">
        <Logo className="h-8" />
        <div className="@container mt-4 w-full">
          <p
            style={nameFit(title)}
            className={cn(
              'display',
              invited
                ? 'text-[min(2.75rem,var(--name-fit),calc(var(--line-fit)*1.9))]'
                : 'text-[min(2rem,var(--name-fit),calc(var(--line-fit)*1.8))]',
            )}
          >
            {title}
          </p>
        </div>
        {story.kind !== 'champion' && (
          <p className="mt-2.5 text-[1.375rem] leading-snug font-semibold text-white/90">
            {story.kind === 'live' ? <LiveBadge onCourt className="px-3 py-1 text-xl" /> : share.headline}
          </p>
        )}
        {invited && share.lines.length > 0 && (
          <p className="mt-1 text-xl leading-snug whitespace-pre-line text-white/90">{share.lines.join('\n')}</p>
        )}
        <div className="my-3 flex min-h-0 w-full flex-1 flex-col justify-center">
          <div ref={shrinkToFit} className="shrink-0">
            {invited && (
              <div className="flex flex-col items-center">
                <QrCode
                  url={url}
                  label=""
                  className={cn('rounded-2xl border-0 p-2.5', isRoomy ? 'size-64' : 'size-40')}
                />
                <Invite text={share.invite} className="mt-3" />
              </div>
            )}
            {story.kind === 'champion' && <Winner champion={story.champion} isRoomy={isRoomy} />}
            {story.kind === 'table' && (
              <div className="text-left">
                <Table
                  compact
                  groups={story.groups.map((group) => ({
                    ...group,
                    rows: group.rows.slice(0, PLACES[story.groups.length - 1] ?? 2),
                  }))}
                />
              </div>
            )}
            {(story.kind === 'live' || story.kind === 'results') && (
              <ul className="flex flex-col gap-3 text-left">
                {story.matches.slice(0, MAX_SCORES).map((match) => (
                  <Score key={match._id} match={match} all={story.matches} big={story.matches.length === 1} />
                ))}
                {story.matches.length > MAX_SCORES && (
                  <li className="text-center text-xl font-semibold text-white/90">
                    and {story.matches.length - MAX_SCORES} more
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>
        {!invited && (
          <div className="flex items-center gap-4 text-left">
            <QrCode url={url} label="" className={cn('border-0', isRoomy ? 'size-28' : 'size-22')} />
            <Invite text={share.invite} />
          </div>
        )}
      </div>
      {/* Instagram's and WhatsApp's buttons cover the lowest part, so it stays empty. */}
      <SponsorSheet className={cn('px-6 pt-5 pb-18', isRoomy && 'pb-20 text-[1.375rem]')} />
    </PosterFrame>
  );
}

/** What the code opens, without the colon that leads to a link in a message. */
function Invite({ text, className }: { text: string; className?: string }) {
  return (
    <div className={className}>
      <p className="heading text-[1.75rem]">{text.replace(/[:,].*$/, '')}</p>
      <p className="mt-1 text-lg leading-snug text-white/90">Scan the code. No sign-in.</p>
    </div>
  );
}

function Winner({ champion: { id, name, how }, isRoomy }: { champion: Champion; isRoomy: boolean }) {
  return (
    <div className="@container flex flex-col items-center text-center">
      <span
        className={cn(
          'relative isolate flex items-center justify-center overflow-hidden rounded-xl bg-ball text-ink',
          isRoomy ? 'h-36 w-30' : 'h-18 w-15',
        )}
      >
        <TileLines />
        <LogoOne className={isRoomy ? 'h-24' : 'h-11'} />
      </span>
      <p className="mt-3 flex items-center gap-2.5 text-[1.375rem] font-semibold text-white/90">
        <TeamBib id={id} name={name} size="sm" /> Champions
      </p>
      <p
        style={nameFit(name)}
        className={cn(
          'display mt-1.5 text-ball',
          isRoomy
            ? 'text-[min(4rem,var(--name-fit),calc(var(--line-fit)*1.6))]'
            : 'text-[min(3.5rem,var(--name-fit),calc(var(--line-fit)*1.4))]',
        )}
      >
        {name}
      </p>
      <p style={lineFit(how.full)} className="mt-2 line-clamp-2 text-[1.375rem] leading-snug font-semibold">
        {how.full}
      </p>
    </div>
  );
}
