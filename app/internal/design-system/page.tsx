'use client';

import { useState, type ReactNode } from 'react';
import { Plus, Shirt, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { CallTrack, type CallStep } from '@/components/auction/CallTrack';
import { ResultStamp } from '@/components/auction/ResultStamp';
import { CourtLines } from '@/components/brand/CourtLines';
import { Logo, LogoMark, Watermark } from '@/components/brand/Logo';
import { Crest } from '@/components/kit/Crest';
import { KitProvider } from '@/components/kit/KitProvider';
import { Shirt as TournamentShirt } from '@/components/kit/Shirt';
import { Place } from '@/components/matches/StandingsTable';
import { Band, PageBody } from '@/components/shell/Band';
import { ShareButton } from '@/components/share/ShareButton';
import { SportIcon } from '@/components/sport/SportIcon';
import { PATTERNS } from '@/convex/lib/kit';
import { SPORTS, SPORT_ORDER } from '@/convex/lib/sports';
import { TeamBib } from '@/components/teams/TeamBib';
import { TeamsProvider } from '@/components/teams/TeamsProvider';
import { Badge, LiveBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, invalidProps } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { kitFor } from '@/helpers/kit';
import { shareTournament } from '@/helpers/share';

/** Living reference for the rules in DESIGN.md, built from the real components. */
export default function DesignSystemPage() {
  return (
    <>
      <Band art="mark">
        <h1 className="display text-4xl sm:text-7xl">Hard court</h1>
        <p className="mt-3 max-w-2xl text-lg text-white/90">
          The Going Once design system: flat court blue, ruled white pages and one yellow ball. The rules behind it are
          in DESIGN.md.
        </p>
      </Band>
      <PageBody className="flex flex-col gap-16">
        <LogoSection />
        <ColourSection />
        <TypeSection />
        <ButtonSection />
        <SportSection />
        <ShirtSection />
        <TeamSection />
        <AuctionSection />
        <ControlSection />
        <ShareSection />
      </PageBody>
    </>
  );
}

function Section({ title, rule, children }: { title: string; rule: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="heading text-2xl">{title}</h2>
      <p className="mt-1 mb-5 max-w-2xl text-muted-foreground">{rule}</p>
      {children}
    </section>
  );
}

function LogoSection() {
  return (
    <Section
      title="Logo"
      rule="A G that ends in a 1. Going once opens the auction, and first place closes the table. On blue the 1 is yellow. On white the letters are ink, and small marks use one colour."
    >
      <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2">
        <div className="court flex min-h-52 items-center justify-center p-6 sm:col-span-2">
          <Watermark />
          <Logo className="h-24 max-w-full sm:h-32" />
        </div>
        <div className="flex min-h-36 items-center justify-center bg-surface p-6">
          <Logo tone="white" className="h-16" />
        </div>
        <div className="flex min-h-36 items-center justify-center gap-6 bg-ball p-6">
          <LogoMark tone="mono" className="h-16" />
          <LogoMark tone="mono" className="h-9" />
          <LogoMark tone="mono" className="h-5" />
        </div>
      </div>
      <p className="mt-6 mb-3 max-w-2xl text-muted-foreground">
        Whoever is top of a table wears the same 1. Nobody else does.
      </p>
      <div className="flex gap-4">
        <Place n={1} first />
        <Place n={2} first={false} />
        <Place n={3} first={false} />
      </div>
    </Section>
  );
}

const COLOURS = [
  { name: 'court', className: 'bg-court', use: 'Main actions, the stage' },
  { name: 'court-deep', className: 'bg-court-deep', use: 'Pressed, shading on blue' },
  { name: 'court-line', className: 'bg-court-line', use: 'Markings and the big G1, on blue' },
  { name: 'court-tint', className: 'bg-court-tint', use: 'Hover and selected rows' },
  { name: 'ball', className: 'bg-ball', use: 'The next action, the number in front, first place' },
  { name: 'ink', className: 'bg-ink', use: 'Text' },
  { name: 'background', className: 'bg-background', use: 'Page' },
  { name: 'surface', className: 'bg-surface', use: 'Cards and sheets' },
  { name: 'positive', className: 'bg-positive', use: 'Done' },
  { name: 'warning', className: 'bg-warning', use: 'Needs attention' },
  { name: 'destructive', className: 'bg-destructive', use: 'Deletes something' },
  { name: 'live', className: 'bg-live', use: 'Happening right now' },
];

function ColourSection() {
  return (
    <Section
      title="Colour"
      rule="Yellow is a fill, never text on white. It marks the one thing to press or read next, so use it once per screen."
    >
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {COLOURS.map((c) => (
          <li key={c.name}>
            <div className={`h-20 rounded-xl border border-border ${c.className}`} />
            <p className="mt-2 font-semibold">{c.name}</p>
            <p className="text-[0.9375rem] text-muted-foreground">{c.use}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function TypeSection() {
  return (
    <Section
      title="Type"
      rule="Anybody does the shouting: wide for headlines, condensed for numbers. Sofia Sans does everything you read."
    >
      <Card className="divide-y divide-border">
        <Specimen name=".display">
          <p className="display text-4xl sm:text-6xl">Who’s up next?</p>
        </Specimen>
        <Specimen name=".heading">
          <p className="heading text-2xl">Old Town Warriors</p>
        </Specimen>
        <Specimen name=".figure">
          <p className="figure text-6xl">12,400</p>
        </Specimen>
        <Specimen name="body">
          <p className="max-w-prose">
            Every signed player goes back in the pool and every team gets its points back. Teams and players are kept.
          </p>
        </Specimen>
      </Card>
    </Section>
  );
}

function Specimen({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-6">
      <p className="w-24 shrink-0 text-muted-foreground">{name}</p>
      {children}
    </div>
  );
}

function ButtonSection() {
  return (
    <Section
      title="Buttons"
      rule="44px tall or more. One ball button per screen. A button says what happens when you press it."
    >
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ball">Draw matches</Button>
        <Button>Save team</Button>
        <Button variant="secondary">
          <Plus /> Add players
        </Button>
        <Button variant="ghost">Cancel</Button>
        <Button variant="destructive">Delete matches</Button>
        <Button variant="destructive-quiet">
          <Trash2 /> Remove team
        </Button>
        <Button disabled>Not yet</Button>
      </div>
      <div className="court mt-4 flex flex-wrap gap-3 rounded-xl p-5">
        <Button variant="ball" size="xl">
          Going once
        </Button>
        <Button variant="on-court" size="xl">
          Sell now
        </Button>
      </div>
    </Section>
  );
}

function SportSection() {
  return (
    <Section
      title="Sports"
      rule="Blue panels carry the markings of the game being played. Inside a tournament they follow its sport by themselves."
    >
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SPORT_ORDER.map((s) => (
          <li key={s} className="court flex h-52 flex-col justify-between rounded-xl p-5">
            <CourtLines sport={s} />
            <SportIcon sport={s} className="size-9 text-ball" />
            <p className="heading text-2xl">{SPORTS[s].label}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Each one gets its colour from its own name. */
const TOURNAMENTS = ['Monsoon Cup', 'Riverside League', 'Harbour Trophy', 'Office Smash', 'Hilltop Open'];

function ShirtSection() {
  return (
    <Section
      title="Shirts"
      rule="What a tournament’s public pages wear instead of blue, in the colours of its logo. Without a logo, its name picks them."
    >
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PATTERNS.map((pattern, i) => (
          <li key={pattern}>
            <KitProvider kit={kitFor(TOURNAMENTS[i], { logo: null, pattern })}>
              <div className="court flex h-60 flex-col items-center justify-end rounded-xl p-5 pb-8">
                <TournamentShirt collar="w-32!" />
                <Crest size="5rem" most={1.7} />
                <p className="heading mt-3 text-2xl">{TOURNAMENTS[i]}</p>
              </div>
            </KitProvider>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const TEAMS = [
  'Riverside Royals',
  'Hilltop Hawks',
  'Strikers',
  'Old Town Warriors',
  'Lakeside Lightning',
  'Mavericks',
  'Northgate Knights',
  'Eastside Eagles',
  'South Bank Spartans',
  'Redwood Rangers',
  'Granite City',
  'Canal Street',
].map((name) => ({ _id: name, name }));

function TeamSection() {
  return (
    <Section
      title="Team bibs"
      rule="A team without a logo wears a bib. Its colour comes from its place in the team list and stays the same in the auction, the matches and the table. Always show the name beside it."
    >
      <TeamsProvider teams={TEAMS}>
        <ul className="grid gap-3 sm:grid-cols-3">
          {TEAMS.map((t) => (
            <li key={t._id} className="flex items-center gap-3 font-semibold">
              <TeamBib id={t._id} />
              {t.name}
            </li>
          ))}
        </ul>
      </TeamsProvider>
    </Section>
  );
}

function AuctionSection() {
  const [step, setStep] = useState<CallStep>(1);
  return (
    <Section
      title="The call"
      rule="Selling takes three presses, like a real auction. The live screen fills the boxes in yellow. The console fills the same boxes in white with a tick, because yellow there is the button for the next call."
    >
      <div className="court flex flex-col gap-6 rounded-xl p-5 sm:p-8">
        <div className="flex min-h-24 items-center">
          {step === 3 ? <ResultStamp sold /> : <p className="figure text-8xl text-ball">400</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-2 font-semibold">Live screen</p>
            <CallTrack step={step} />
          </div>
          <div>
            <p className="mb-2 font-semibold">Console</p>
            <CallTrack step={step} quiet />
          </div>
        </div>
        <Button variant="on-court" className="self-start" onClick={() => setStep(((step + 1) % 4) as CallStep)}>
          Next step
        </Button>
      </div>
    </Section>
  );
}

function ControlSection() {
  const [view, setView] = useState<'teams' | 'players'>('teams');
  const confirm = useConfirm();

  async function ask() {
    const ok = await confirm({
      title: 'Delete all matches?',
      body: 'This is only a demo. Nothing will be deleted.',
      action: 'Delete matches',
      destructive: true,
    });
    if (ok) toast.success('Matches deleted');
  }

  return (
    <Section
      title="Controls"
      rule="Labels sit above fields. Dialogs come up from the bottom on phones. Empty screens say what to do first."
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-5 p-5">
          <Segmented
            label="Example view"
            value={view}
            onChange={setView}
            options={[
              { value: 'teams', label: 'Teams', count: 6 },
              { value: 'players', label: 'Players', count: 36 },
            ]}
          />
          <Field label="Team name" htmlFor="ds-team" hint="Shown on the live screen.">
            <Input id="ds-team" placeholder="Riverside Royals" />
          </Field>
          <Field label="Mobile number" htmlFor="ds-phone" error="Please enter a valid 10-digit mobile number.">
            <Input id="ds-phone" {...invalidProps('ds-phone', true)} type="tel" defaultValue="98765 4321" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <LiveBadge />
            <span className="rounded-sm bg-court p-1.5">
              <LiveBadge onCourt />
            </span>
            <Badge variant="court">Captain</Badge>
            <Badge variant="positive">Finished</Badge>
            <Badge variant="warning">Unsold</Badge>
            <Badge>Created it</Badge>
          </div>
          <Button variant="secondary" className="self-start" onClick={() => void ask()}>
            Open a confirmation
          </Button>
        </Card>
        <EmptyState
          icon={Shirt}
          title="No teams yet"
          body="Type a name above and press Add. You need at least two."
          className="justify-center"
        />
      </div>
    </Section>
  );
}

function ShareSection() {
  return (
    <Section
      title="Sharing"
      rule="WhatsApp first, then the link, then the other apps. The menu shows the message before it goes. One share button to a screen, and it shares whatever that screen is about."
    >
      <ShareButton share={shareTournament({ name: 'Riverside Premier League', token: 'demo' })} />
    </Section>
  );
}
