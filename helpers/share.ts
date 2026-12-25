import { buildLiveUrl } from '@/helpers/live';
import {
  findChampion,
  isPlayable,
  liveLine,
  matchTally,
  resultLine,
  scoreLine,
  type BracketView,
  type Champion,
  type Match,
  type StandingGroup,
} from '@/helpers/matches';

/** The news in a share, for drawing it as a picture. `link` is a plain invitation. */
export type Story =
  | { kind: 'link' }
  | { kind: 'live'; matches: Match[] }
  | { kind: 'champion'; champion: Champion }
  | { kind: 'table'; groups: StandingGroup[] }
  | { kind: 'results'; matches: Match[] };

/** Something worth sending: a line of news, the details under it, and the link that goes with them. */
export type Shareable = {
  /** Heads the share menu, and names the button that opens it. */
  action: string;
  /** The tournament's name. */
  title: string;
  headline: string;
  lines: string[];
  /** Sits right in front of the link. */
  invite: string;
  url: string;
  story: Story;
};

/** Enough for a chat message or a picture. The link has the rest. */
const MAX_MATCHES = 4;
const LEAGUE_ROWS = 10;
const GROUP_ROWS = 4;

/**
 * What to say about a tournament right now: who won, the match in play, the
 * table, or an invitation when there is no news yet. `view` is what the person
 * is looking at, so sharing from the table sends the table.
 */
export function shareTournament({
  name,
  token,
  data,
  view,
  closed = false,
}: {
  name: string;
  token: string;
  /** Leave out to share only the link. */
  data?: BracketView | null;
  view?: 'table';
  /** The organizer has finished the tournament, so nothing more is coming. */
  closed?: boolean;
}): Shareable {
  const story = data ? storyOf(data, view) : ({ kind: 'link' } as const);
  const over = closed || story.kind === 'champion';
  const share = {
    title: name,
    story,
    invite: over ? 'Full results:' : 'Follow live:',
    // On a phone the table is a tab, so the link opens on the thing the message is about.
    url: buildLiveUrl(token, story.kind === 'table' ? 'table' : undefined),
  };
  switch (story.kind) {
    case 'champion':
      return {
        ...share,
        action: 'Share the result',
        headline: `${story.champion.name} are the champions`,
        lines: championLines(story.champion, data!),
      };
    case 'live':
      return {
        ...share,
        action: 'Share the score',
        headline: 'On now',
        lines: story.matches.map((m) => plain(liveLine(m, data!.matches))),
      };
    case 'table':
      return { ...share, action: 'Share the table', headline: tableHeadline(data!), lines: tableLines(story.groups) };
    case 'results':
      return {
        ...share,
        action: 'Share the results',
        headline: 'Latest results',
        lines: story.matches.map((m) => resultText(m, data!)),
      };
    case 'link':
      return {
        ...share,
        action: over ? 'Share the results' : 'Share the live link',
        headline: over ? 'See how it finished.' : 'Bids, scores and the table as they happen.',
        lines: [],
        invite: over ? share.invite : 'Follow live, no sign-in:',
      };
  }
}

function storyOf(data: BracketView, view?: 'table'): Story {
  const champion = findChampion(data);
  if (champion) return { kind: 'champion', champion };

  const live = data.matches.filter((m) => m.isLive);
  const started = data.standings.some((g) => g.rows.some((r) => r.played > 0));
  if (live.length > 0 && !(view === 'table' && started)) return { kind: 'live', matches: live.slice(0, MAX_MATCHES) };

  // Once a knockout is under way the group tables are old news, unless the table is what they asked for.
  const played = data.matches.filter((m) => isPlayable(m) && m.status === 'done');
  const knockout = played.filter((m) => m.stage === 'knockout').sort((a, b) => b.round - a.round || a.slot - b.slot);
  if (knockout.length > 0 && !(view === 'table' && started)) {
    return { kind: 'results', matches: knockout.slice(0, MAX_MATCHES) };
  }
  return started ? { kind: 'table', groups: topRows(data) } : { kind: 'link' };
}

/** How they won it. A league is won in the table, so that comes too. */
function championLines({ how, detail }: Champion, data: BracketView): string[] {
  if (!data.matches.some((m) => m.stage === 'knockout')) {
    return [plain(how.full), '', ...tableLines(topRows(data))];
  }
  return [plain(how.full), ...(detail ? [plain(detail)] : [])];
}

function topRows({ standings }: BracketView): StandingGroup[] {
  const groups = standings.filter((g) => g.rows.length > 0);
  const rows = groups.length > 1 ? GROUP_ROWS : LEAGUE_ROWS;
  return groups.map((g) => ({ ...g, rows: g.rows.slice(0, rows) }));
}

function tableHeadline(data: BracketView): string {
  const group = data.matches.filter((m) => m.stage === 'group');
  const { done, total } = matchTally(group);
  return done === total ? 'Final table' : `Table after ${done} of ${total} matches`;
}

function tableLines(groups: StandingGroup[]): string[] {
  return groups.flatMap((g, i) => [
    ...(groups.length > 1 ? [...(i > 0 ? [''] : []), g.label] : []),
    ...g.rows.map((r, n) => `${n + 1}. ${r.name}, ${r.points} ${r.points === 1 ? 'pt' : 'pts'}`),
  ]);
}

/** "Hawks 2–1 Royals", and who went through when the scores are level. */
export function resultText(m: Match, { matches, sport }: Pick<BracketView, 'matches' | 'sport'>): string {
  const line = scoreLine(m, matches);
  const level = m.decidedFor && m.scoreA === m.scoreB;
  return plain(level ? `${line} (${resultLine(m.teamAName ?? '', m.teamBName ?? '', m, sport)})` : line);
}

/** The app glues scores together with word joiners. Some chat apps draw those as boxes. */
const plain = (text: string) => text.replaceAll('\u2060', '');

/** The message without its link. WhatsApp turns the asterisks into bold. */
export function messageOf({ title, headline, lines, invite }: Shareable, bold = false): string {
  const name = bold ? `*${title.replaceAll('*', '')}*` : title;
  return [`${name}\n${headline}`, lines.join('\n'), invite].filter(Boolean).join('\n\n');
}

/** Web addresses that open each app with the message ready to send. */
export function shareLinks(share: Shareable) {
  const { url, title, headline, lines, story } = share;
  const query = (params: Record<string, string>) =>
    Object.entries(params)
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join('&');
  return {
    whatsapp: `https://wa.me/?${query({ text: `${messageOf(share, true)} ${url}` })}`,
    // Facebook ignores any text and builds the post from the page's own preview.
    facebook: `https://www.facebook.com/sharer/sharer.php?${query({ u: url })}`,
    // Telegram puts the link first, so the line that introduces it goes.
    telegram: `https://t.me/share/url?${query({ url, text: messageOf({ ...share, invite: '' }) })}`,
    // Short enough for a post. "On now" says little without the score.
    x: `https://x.com/intent/post?${query({ text: `${title}: ${story.kind === 'live' ? lines[0] : headline}`, url })}`,
  };
}
