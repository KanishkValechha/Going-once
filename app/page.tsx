import type { ReactNode } from 'react';
import { Logo, Watermark } from '@/components/brand/Logo';
import { AccountActions, HeaderAction } from '@/components/landing/AccountActions';
import { DemoLot } from '@/components/landing/DemoLot';
import { AuctionDemo, LivePhone, ScoreDemo, TableDemo } from '@/components/landing/StageDemos';
import { SportIcon } from '@/components/sport/SportIcon';
import { SPORTS, SPORT_ORDER } from '@/convex/lib/sports';
import { TeamsProvider } from '@/components/teams/TeamsProvider';

const SAMPLE_TEAMS = ['Riverside Royals', 'Hilltop Hawks', 'Strikers', 'Old Town Warriors'].map((name) => ({
  _id: name,
  name,
}));

export default function Home() {
  return (
    <TeamsProvider teams={SAMPLE_TEAMS}>
      <section className="court">
        <Watermark className="max-lg:top-auto max-lg:-right-[45%] max-lg:-bottom-10 max-lg:h-[36rem] max-lg:translate-y-0" />
        <div className="mx-auto max-w-6xl px-4 pt-[env(safe-area-inset-top)] pb-10 sm:px-6 lg:pb-20">
          <header className="flex h-24 items-center justify-between">
            <Logo className="h-11 sm:h-14" />
            <HeaderAction />
          </header>
          <div className="grid items-center gap-10 pt-6 lg:grid-cols-[1.08fr_1fr] lg:gap-14 lg:pt-12">
            <div>
              <h1 className="display text-[clamp(2.75rem,12.5vw,5.25rem)]">From first bid to final table.</h1>
              <p className="mt-5 max-w-md text-lg text-white/90 sm:text-xl">
                Auction players to teams, score the matches from your phone, and let everyone follow on one link.
              </p>
              <ul aria-label="Sports" className="mt-5 flex flex-wrap gap-x-4 gap-y-2 font-semibold text-white/90">
                {SPORT_ORDER.filter((s) => s !== 'other').map((s) => (
                  <li key={s} className="flex items-center gap-1.5">
                    <SportIcon sport={s} className="size-5 text-ball" /> {SPORTS[s].label}
                  </li>
                ))}
              </ul>
              <div className="mt-7">
                <AccountActions />
              </div>
            </div>
            <DemoLot />
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        <Stage
          title="The auction"
          body="A hand goes up, you tap the team. The next bid is worked out for you, and a team that can’t afford it is locked out, with enough held back to fill its squad."
          hint="Tap a team to place a bid."
        >
          <AuctionDemo />
        </Stage>
        <Stage
          title="The matches"
          body="Draw a league, a knockout, or groups with a knockout. Whoever is on the sideline keeps score from their phone: sets in volleyball, ball by ball in cricket, goals in football. Spectators see it change."
          hint="Pick a sport and add to the score."
        >
          <ScoreDemo />
        </Stage>
        <Stage
          title="The table"
          body="It updates when a match is finished, and splits level teams the way your sport does: set difference, net run rate or goal difference. In a knockout, winners move into the next round of the bracket."
        >
          <TableDemo />
        </Stage>
      </main>

      <section className="court mt-6">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 pt-14 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:pt-20">
          <div className="flex flex-col gap-6 lg:pb-20">
            <h2 className="display max-w-xl text-4xl sm:text-6xl">One link for everyone watching</h2>
            <p className="max-w-lg text-lg text-white/90 sm:text-xl">
              Put the QR code on the wall or drop the link in your group. It shows the auction, then the scores, then
              the table, on a phone or a projector. Nobody needs an account to watch.
            </p>
            <AccountActions />
          </div>
          <LivePhone />
        </div>
      </section>
      <footer className="bg-ink pb-[env(safe-area-inset-bottom)] text-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <Logo className="h-12" />
        </div>
      </footer>
    </TeamsProvider>
  );
}

function Stage({ title, body, hint, children }: { title: string; body: string; hint?: string; children: ReactNode }) {
  return (
    <section className="grid items-center gap-6 border-border py-12 not-last:border-b max-lg:grid-cols-[minmax(0,1fr)] lg:grid-cols-[1fr_1.15fr] lg:gap-16 lg:py-20">
      <div>
        <h2 className="display text-4xl sm:text-5xl">{title}</h2>
        <p className="mt-3 max-w-md text-lg text-muted-foreground">{body}</p>
        {hint && <p className="mt-3 font-semibold text-court">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}
