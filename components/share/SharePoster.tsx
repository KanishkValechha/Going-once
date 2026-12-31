'use client';

import { CourtLines, TileLines } from '@/components/brand/CourtLines';
import { Logo, LogoOne } from '@/components/brand/Logo';
import { Place } from '@/components/matches/StandingsTable';
import { QrCode } from '@/components/share/QrCode';
import { useSponsors } from '@/components/sponsors/SponsorsProvider';
import { SponsorLogo } from '@/components/sponsors/SponsorLogo';
import { SponsorSheet } from '@/components/sponsors/SponsorSheet';
import { useSport } from '@/components/sport/SportProvider';
import { TeamBib } from '@/components/teams/TeamBib';
import { LiveBadge } from '@/components/ui/badge';
import { nameFit } from '@/helpers/fit';
import {
  resultLine,
  sideName,
  sideOnTop,
  sideScore,
  type Champion,
  type Match,
  type StandingGroup,
} from '@/helpers/matches';
import { setsWon } from '@/convex/lib/scoring';
import type { Shareable } from '@/helpers/share';
import { cn } from '@/lib/utils';

/** A picture has room for this many scores, or fewer above the sponsors. The link has the rest. */
const MAX_SCORES = { plain: 3, sponsored: 2 };

/** Above the sponsors, how many places fit in each of one, two, three or four tables. */
const SPONSORED_ROWS = [7, 6, 2, 2];

/**
 * A share as a tall picture, for an Instagram story or a WhatsApp status. Those
 * apps cover the top and bottom with their own buttons, so both ends stay empty.
 * It is 540 by 960 at the usual text size, and saved at twice that. A phone has
 * to draw the same picture as a laptop, so there is no `sm:` or `lg:` in here,
 * and the size is in rem: larger browser text makes all of it bigger, not just
 * the words.
 */
export function SharePoster({ share }: { share: Shareable }) {
  const { story, title, url } = share;
  const invited = story.kind === 'link';
  const sponsors = useSponsors();
  const sponsored = sponsors.length > 0;
  const titleSponsor = sponsors.find((s) => s.isTitle);
  const hasSheet = sponsors.some((s) => !s.isTitle);
  const maxScores = sponsored ? MAX_SCORES.sponsored : MAX_SCORES.plain;
  return (
    <div className={cn('poster court flex h-240 w-135 flex-col px-10 pt-22', !hasSheet && 'pb-24')}>
      {/* Chrome reports a different `display` for cut-off text than the one that cuts it off, and the picture copies that. */}
      <style>{'.poster [class*=line-clamp] { display: -webkit-box !important; }'}</style>
      {/* Turned over, so the corner of the court is at the top and the QR code sits on plain blue. */}
      <CourtLines className="top-0 bottom-auto size-72 -scale-y-100 max-lg:block xl:size-72" />
      <Logo className={cn('self-start', sponsored ? 'h-9' : 'h-12')} />
      <div className={cn('@container', sponsored ? 'mt-5' : 'mt-7')}>
        <p
          style={nameFit(title)}
          className={cn(
            'display',
            // Three lines or so at most. A long name gets smaller instead of losing its end.
            'text-[min(var(--largest),var(--name-fit),calc(var(--line-fit)*2.6))]',
            nameSize(invited, sponsored),
          )}
        >
          {title}
        </p>
      </div>
      {titleSponsor && (
        <div className="mt-4 flex items-center gap-4">
          <p className="text-lg font-semibold text-white/90">Title sponsor</p>
          <SponsorLogo sponsor={titleSponsor} box={hasSheet ? [17, 6] : [21, 8]} isCard />
        </div>
      )}
      {/* The champion's panel says all of it. */}
      {story.kind !== 'champion' && (
        <p
          className={cn(
            'font-semibold text-white/90',
            titleSponsor ? 'mt-5' : 'mt-3',
            invited && !sponsored ? 'text-[1.75rem] leading-snug' : 'text-2xl',
          )}
        >
          {story.kind === 'live' ? <LiveBadge onCourt className="px-3 py-1 text-xl" /> : share.headline}
        </p>
      )}
      {invited && share.lines.length > 0 && (
        <p className="mt-3 text-2xl leading-snug whitespace-pre-line text-white/90">{share.lines.join('\n')}</p>
      )}
      <div className="flex min-h-0 flex-1 flex-col justify-center">
        {story.kind === 'champion' && <Winner {...story.champion} />}
        {story.kind === 'table' && <Table groups={story.groups} />}
        {(story.kind === 'live' || story.kind === 'results') && (
          <ul className="flex flex-col gap-3">
            {story.matches.slice(0, maxScores).map((m) => (
              <Score key={m._id} match={m} all={story.matches} big={story.matches.length < maxScores} />
            ))}
            {story.matches.length > maxScores && (
              <li className="text-xl font-semibold text-white/90">and {story.matches.length - maxScores} more</li>
            )}
          </ul>
        )}
      </div>
      {/* With no news to show, the code is the picture. It can go up on a wall too. */}
      <div className={cn('flex', invited && !sponsored ? 'flex-col gap-6' : 'items-center gap-5')}>
        <QrCode url={url} label="" className={cn('border-0', qrSize(invited, sponsored))} />
        <div>
          <p className={cn('heading', invited ? 'text-4xl' : 'text-[1.75rem]')}>
            {share.invite.replace(/[:,].*$/, '')}
          </p>
          {(invited || !sponsored) && (
            <p className={cn('mt-1.5 leading-snug text-white/90', invited && !sponsored ? 'text-2xl' : 'text-xl')}>
              Scan the code. No sign-in.
            </p>
          )}
        </div>
      </div>
      <SponsorSheet withoutTitle className="-mx-10 mt-7 px-6 pt-4 pb-22" />
    </div>
  );
}

function nameSize(invited: boolean, sponsored: boolean) {
  if (!invited) return '[--largest:2.125rem]';
  return sponsored ? '[--largest:2.75rem]' : '[--largest:3.75rem]';
}

function qrSize(invited: boolean, sponsored: boolean) {
  if (invited) return sponsored ? 'size-44 rounded-2xl p-2' : 'size-72 rounded-2xl p-3';
  return sponsored ? 'size-20' : 'size-28';
}

function Winner({ id, name, how, detail }: Champion) {
  // Side by side, the winner is short enough to leave the sponsors their room.
  const sponsored = useSponsors().length > 0;
  return (
    <div className={cn('flex', sponsored ? 'items-center gap-6' : 'flex-col gap-4')}>
      <span className="relative isolate flex h-40 w-32 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-ball text-ink">
        <TileLines />
        <LogoOne className="h-26" />
      </span>
      <div className="@container min-w-0 flex-1">
        <p className="flex items-center gap-3 text-2xl font-semibold text-white/90">
          <TeamBib id={id} name={name} /> Champions
        </p>
        <p
          style={nameFit(name)}
          className="display mt-2.5 text-[min(3.25rem,var(--name-fit),calc(var(--line-fit)*2.3))] text-ball"
        >
          {name}
        </p>
        <p className="mt-3 line-clamp-3 text-2xl leading-snug font-semibold">{how.full}</p>
        {detail && <p className="mt-1 text-xl text-white/90 tabular-nums">{detail}</p>}
      </div>
    </div>
  );
}

function Table({ groups }: { groups: StandingGroup[] }) {
  const one = groups.length === 1;
  // More than four groups can't all fit, and the link has the rest.
  const shown = groups.slice(0, 4);
  const sponsored = useSponsors().length > 0;
  const pairs = shown.length > 2 || (sponsored && !one);
  const tight = !one || shown[0].rows.length > (sponsored ? 3 : 6);
  return (
    <div className={cn('grid gap-3', pairs && 'grid-cols-2')}>
      {shown.map((g) => (
        <div
          key={g.groupIndex}
          // Bibs only need their white edge on blue.
          className={cn('rounded-2xl bg-surface text-foreground [--bib-edge:0px]', tight ? 'px-4 py-1' : 'px-5 py-2')}
        >
          {!one && <p className="heading pt-1.5 text-lg">{g.label}</p>}
          <ol className="divide-y divide-border">
            {g.rows.slice(0, sponsored ? SPONSORED_ROWS[shown.length - 1] : undefined).map((r, i) => (
              <li key={r.teamId} className={cn('flex items-center gap-2.5', tight ? 'h-9' : 'h-14')}>
                <Place n={i + 1} first={i === 0} />
                {!pairs && <TeamBib id={r.teamId} name={r.name} size={tight ? 'xs' : 'sm'} />}
                <span className={cn('min-w-0 flex-1 truncate font-semibold', tight ? 'text-lg' : 'text-xl')}>
                  {r.name}
                </span>
                <span className={cn('figure font-black!', tight ? 'text-2xl' : 'text-3xl')}>{r.points}</span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

function Score({ match, all, big }: { match: Match; all: Match[]; big: boolean }) {
  const sport = useSport();
  // While it's on, yellow marks who is in front. Once it's over it's whoever won.
  const top = match.isLive ? sideOnTop(match) : match.winnerTeamId === match.teamAId ? 'A' : 'B';
  // The big numbers are for the set in play, so the sets already won go beside them.
  const before = match.isLive && match.sets && match.sets.length > 1 ? setsWon(match.sets.slice(0, -1)) : null;
  // Level scores need the reason in words.
  const decider =
    match.decidedFor &&
    match.scoreA === match.scoreB &&
    resultLine(match.teamAName ?? '', match.teamBName ?? '', match, sport);
  return (
    <li className={cn('rounded-2xl border-2 border-white/40 bg-court', big ? 'px-6 py-3' : 'px-5 py-1.5')}>
      {(['A', 'B'] as const).map((side) => {
        const name = sideName(match, side, all);
        const score = sideScore(match, side);
        const sets = before && (side === 'A' ? before.a : before.b);
        const note = sets === null ? score.note : `${sets} ${sets === 1 ? 'set' : 'sets'}`;
        return (
          <div key={side} className={cn('flex items-center gap-3.5', big ? 'h-18' : 'h-11')}>
            <TeamBib id={side === 'A' ? match.teamAId : match.teamBId} name={name} size={big ? 'md' : 'sm'} />
            <span
              className={cn(
                'min-w-0 flex-1 leading-tight font-bold wrap-break-word',
                big ? 'line-clamp-2 text-2xl' : 'line-clamp-1 text-xl',
              )}
            >
              {name}
            </span>
            {note && <span className="shrink-0 text-lg text-white/90 tabular-nums">{note}</span>}
            <span className={cn('figure font-black!', big ? 'text-6xl' : 'text-4xl', side === top && 'text-ball')}>
              {score.main}
            </span>
          </div>
        );
      })}
      {decider && <p className="line-clamp-1 pb-1 text-lg text-white/90">{decider}</p>}
    </li>
  );
}
