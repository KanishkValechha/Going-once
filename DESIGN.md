# Going Once design system: Hard court

Flat court blue on top, a white page with ruled lines below, and one bright yellow ball. Admins can
see every piece rendered at `/internal/design-system`. Tokens live in [`app/globals.css`](app/globals.css).

## Who it is for

| Person     | Device                    | What they need                                       |
| ---------- | ------------------------- | ---------------------------------------------------- |
| Auctioneer | Laptop, sometimes a phone | Record a bid in one tap without looking for the team |
| Scorer     | Phone, outdoors, one hand | Add a point without zooming or typing                |
| Spectator  | Phone, or a projector     | See the bid or the score at a glance, no sign-in     |
| Organizer  | Phone or laptop           | Know the next step                                   |
| Player     | Phone, from a chat link   | Sign up and pay without losing what they typed       |

The theme is light on purpose. Dark screens are hard to read in daylight.

## Logo

A G that ends in a 1. "Going once" opens the auction, and first place closes the table.

- On blue or ink, the G and the letters are white and the 1 is yellow. This is the main version.
- On white, use `tone="white"`: blue G, ink 1 and letters. Blue and ink are too close to tell apart
  when small, so use `tone="mono"` under 32px. On yellow, use `mono` in ink.
- The outlines live in `components/brand/paths.ts`. Don't set the name in live text.
- `<Place>` puts the same 1 on whoever is top of a table. Nothing else gets to use it.
- `<Watermark>` is a giant G1 cropped by the right edge of a panel. It is for pages outside a
  tournament. Inside one, `<CourtLines>` draws the sport instead. Both use `court-line`.

## Page

Every screen starts with a `<Band>`: solid blue, carrying on from the header, with the page title in
`.display` and whatever is happening now. Under it, `<PageBody>` is white. Lists there are flat, with
hairlines (`.ruled` and `.ruled-row`). Keep boxes for things you pick up and act on: a match, a
tournament, a player in the pool. Things you can tap get the darker `border-input` edge, and
things you only read keep the light one.

The header is part of the band. `.page-header` turns clear while a band sits right under it, so the
court lines run behind both, and goes solid blue once the page scrolls. Set `--header` when a screen
has a taller one. Use `<TitleBand>` for a page with a title and one live fact, such as who is top.

A match in play shows two names over two huge numbers, with the number in front in yellow. In cricket
the side batting is marked "Batting", because the lower score isn't losing yet. Sets won and finished
sets sit under the digits, each number on its own team's side and the winner's in bold. Two or three
matches at once stand side by side with a rule between them, and each pair closes up around its own
middle so scores from different matches never look like one. On a phone and on a projector, several
matches show sets won only, so more fits on the first screen.

When a tournament ends, `<ChampionBanner>` puts the logo's 1 on a yellow tile beside the winner, over
the court of the sport they won or the tournament's shirt, and
the knockout moves above the groups. Names in `.display` never break inside a word: put them in an
`@container` and cap the size with `nameFit()` from `helpers/fit.ts`. Bids use `figureFit()`.

## The shirt

The pages that players and spectators open, the sign-up form and the live page, wear the tournament's own kit. The top is
a shirt: cloth in the colour of the logo with a pattern in two shades of it, the logo as the crest, a collar with Going
Once on the label in the neck, and a hem in the logo's second colour. What organizers work in never wears one.

- The colour only ever comes from a logo. Without one, or with one in black, white or grey, the shirt is court blue.
- Until there is a logo, the crest has the name's letters. The name also picks the pattern, until somebody else does. The
  year isn't part of that, so next year's cup looks like this one.
- `<KitProvider>` turns everything that is `court` inside it into the cloth's colour, so use the same classes as anywhere
  else. `<Shirt>` is the art behind a panel, and `<Crest>` the logo or the letters. Dialogs open outside it and stay blue.
- The server keeps the colours found in the logo. `helpers/kit.ts` makes cloth out of them each time, always dark enough
  for small white words on a projector, and a test holds it to that. Yellow logos get black cloth with yellow edges.
- Organizers add whatever picture they have. `helpers/prepareCrest.ts` cuts it out of its background and gives it a white
  edge, so it stands out on any cloth. The five patterns are the only other choice. Don't add a colour picker.
- Names, bids and scores sit on top of the pattern. Keep them clear of the collar.

## New tournament

`/admin/new` asks one question at a time: the name, the sport, its match rules if there is anything to set, the auction,
what players fill in to sign up, and the entry fee if there is one. The format is asked when the matches are drawn. The
question is on the white side, and the blue side shows what the answer means. On a phone the picture sits above the
question. The files are in `components/new-tournament`: `answers.ts` has the answers and the order of the questions,
`useQuestions.ts` which one is up.

- The logo is asked for under the name, because both show in the same picture. It is optional and can wait for Settings.
- Only the name and the sport need an answer. The rest starts with the usual one, so Enter goes past it. "Skip" does too,
  and drops whatever was changed. It passes one question, never the ones after it, so nobody creates a tournament before
  they are done with it.
- No sign-up form is made unless the organizer asks for one. The question about it says what is always asked and starts
  with nothing else ticked. "I’ll add players myself" creates the tournament without a form.
- A playing role is picked from a dropdown that starts with the sport's own roles. "Add your own" adds any other question,
  starting as a dropdown with its choices in view. Both open in a dialog, so the question itself stays one screen.
- The entry fee is a question of its own, so nobody shares a free form by mistake. Its picture has the real payment QR code.
- `<PayTo>` asks where the fee goes, here and in "Edit the form". Uploading a QR code is the one big button. A UPI ID and a
  phone number are links under it, and their fields only show once somebody wants them. We keep the ID and the name from the
  code, never the picture. A phone number can't go in a QR code, so players copy it.
- Show, don't explain. A picture uses the real rules: the highest bid from `convex/lib/budget.ts` and the next
  bid from `convex/lib/increment.ts`. When one of those changes, so does the picture.
- Picking an answer never goes on by itself, because the picture shows what it means after the pick. It also never moves
  the choices away from the finger.
- Each question has its own `?step=` in the address, so the browser's Back goes to the one before. The answers survive
  Back and a reload. Only the close button drops them, and it asks first.
- On a small phone (`short:`) a question, its picture and the buttons fit without scrolling. Check that when you add one.

## Setting up

Many organizers don't know yet how many teams or players there will be, so nothing asks them to decide it first. Until
the auction starts or matches are drawn, Home suggests one step in the band and lists every other way under "You can also".
None of them waits for another.

- `nextStep()` in `helpers/tournament.ts` picks the suggestion from what is there: sign-ups to review first, then players,
  then teams, then the auction. With two teams and a player up it is always the auction. When you add a way to start, add
  it to `<SetupOptions>` too.
- While the form is open and nobody has signed up, Home and Sign-ups show `<InvitePlayers>`: WhatsApp, the QR code, Share
  and Edit the form. After that `<SignupForm>` is one line with two buttons. What the form asks, the preview and closing it
  are behind "Edit the form", so don't repeat them outside it.
- `<MakeForm>` makes a form later, with the same questions as a new tournament.
- When the numbers don't fit, offer the squad size that does beside the main step, with `<FitSquads>`. It is never the
  yellow button, because more players may still come. The size comes from `squadSizeThatFits()` in `convex/lib/budget.ts`.
  Don't send people to Settings for it.
- An empty list points to another way to start.

Going on air needs two teams, and players or drawn matches, because the link would show nothing without them. The rule is in
`convex/lib/onAir.ts`, for the button and the server. Say what is missing and link straight to it. Short squads get a
note, not a refusal.

## Loading

Don't let a page go blank or turn white while its data loads. Open it with the real header, the real band and the title if
we know it, so the page keeps its shape when the data arrives. `components/shell/Frames.tsx` has a frame for the dashboard, for
People, for a new tournament, for every page of a tournament and for the auction console. A full load shows the same frame while it signs you
in and checks that you're invited. Never show "You're not on the list yet" before the server has said so. If the check
fails, say that instead.

- Use what the last screen already knows. A tournament opened from the dashboard shows its Home page straight away.
- A tab you have already seen opens at once. Load a tab's data with `useTournamentQuery()`, which keeps it up to date until
  you leave the tournament. `TournamentProvider` also fetches what Matches, Table and Squads need before anyone taps them.
  Don't add anything there that changes with every bid, except what Home needs until the auction has begun. The list under
  Sign-ups comes in pages, so it still loads again.
- Until a tab's own data is in, show `<TabFrame>`, so the band and the title stay where they are. Every tab has one
  line under its title, even when there is nothing to report yet.
- Put `<LoadingNote>` where the content will be. It is a line of text that only appears after half a second, because words
  that come and go faster than you can read them look like a flash. Waits that follow each other count as one.
- No grey shapes or shimmer. They move without anything having changed (rule 7).
- Give links between these pages `prefetch`, so a tap doesn't wait for the server.
- Views inside a page, like the ones in Squads, change the address with `window.history.replaceState`, which doesn't wait
  for the server either.

## Wrong links and errors

Both use `<GateScreen>`: what happened in plain words, then what to do about it.

- A tournament that doesn't exist and one you haven't been added to look the same, so a link never gives away that a
  tournament exists.
- Only offer "Try again" when trying again can help.

## Projector

The live page has a third size, `tv:`, from 1700px wide. While a match is on or a champion is known, the
tournament name moves into the header and the result fills the band. Digits are 19rem tall for one
match and 12rem for several. Everything below is 1.3 times its normal size, which fits a four-team
table on the first screen. A longer league splits into two halves side by side, with
the next matches on one line above it, because nobody can scroll a projector. During an auction the squads scale up too, and SOLD, the price and the
buyer are the largest things in the room. The stage stays the height of the window, so the call bar is always in
view, and seven squads or more get tighter rows. More than ten go down to one line each. `short:` is a
phone with little height, such as a small one with the browser's bars showing. The scoring sheets use it to keep every
button in reach without scrolling.

The live page never goes blank. The server sends it with the tournament already in it, and if that takes too long the
top of the page goes out alone, on blue, because whose shirt it is isn't known yet. While it is open it follows the auction and the matches at the same time, so
the auction stays up until the matches can replace it in one step. When you add something to it, load it in
`app/live/page.tsx` and in `LiveScreen` instead of further down, or the room gets a spinner.

## Sponsors

A tournament has up to eight sponsors, and one of them can be the title sponsor. They are added in Settings, and Home links
there. Without any, the pages for the public and the pictures leave no space for them.

- The title sponsor is named above their logo and gets the most room. The others share one size.
- On the live page and the sign-up page, `<SponsorBoards>` stand where the shirt ends, like the boards along a pitch. The words
  "Title sponsor" are on a tab that stands on their board. The boards take their height from `--sponsors`, so the player, the
  bid and the score make room for them and never sit under them.
- When the others don't fit in one row, the rows take turns every eight seconds. The title sponsor stays. With reduced motion
  they change without rolling.
- Between players on the big screen, and in anything saved, `<SponsorSheet>` shows everyone at once on white. In a
  saved table or the squads PDF the title sponsor is at the top and the others at the end.
- Never crop, stretch or recolour a logo. `prepareLogo()` cuts away the empty space around it and finds its background colour,
  which fills the rest of the board. A see-through logo with white words gets a dark one. `fitLogo()` gives wide and tall logos the same area.
- Every sponsor's logo is stored as a JPEG made in the browser, because an SVG can carry scripts.

## Landing page

One 3D court from top to bottom, with a ball that follows the scroll. Each `data-stop` section is one stop, and its height
in `Landing.module.css` is how long the ball stays there. `LEG` is how much of that is the way to the next one. In
`components/landing`:

- `Landing.tsx` is the page. The stops that play something have a file each: `AuctionStop`, `MatchesStop`, `FinalStop`.
- `story.ts` holds what plays when, for the words and the court alike.
- `useCourt.ts` loads the court, `runCourt.ts` draws it and fades the words as the page scrolls, and `useMoves.ts` is what
  the buttons and keys do. `scroll.ts` turns the scroll position into a stop.
- `scene.ts` puts the 3D court together, with the logo at the start. `court/` has a file for each stop after that, the
  ball, the camera and the paint between stops.

The page follows one tournament through one weekend, so visitors see that Going Once hosts all of it and not only the
auction: Royals buy a player on Friday, win their semifinal on Saturday and the final on Sunday. The draw is painted on
the court on the way to the semifinal, and again with Royals through on the way to the final. Keep the teams and numbers
in step across the stops, and only show what the app can do.

- Three sports play one at a time and are tagged "Built in". The fourth place shows other games with their own rules, then
  takes any name the visitor types, so the page never looks like a closed list. To add a sport, add it to `GAMES` and
  `SCORES` in `story.ts`, give it a court and a ball path in `court/matches.ts` and its camera in
  `matchesView` in `court/camera.ts`, and add its words to `BUILT_IN` in `MatchesStop.tsx`.
- The four chapter links jump straight there and the ball flies over, so nothing in between flashes past. The words
  wait for the ball to land. A jump over several stops follows a dashed line instead of showing them. The links sit beside the logo on a wide screen and along the bottom of a tall one, and never
  move when Sign in appears.
- Between stops the words fade out, a short caption says where the ball is going, and the next words fade in. The fades run
  on a clock, so words are never left half there. New words wait until the old ones are gone. Wherever the scroll stops
  with words up, the scene beside them finishes too, so the two always agree (`restOn` in
  `scroll.ts`).
- The final is played on the scorer's keypad and shown on the big screen. Both are painted to match `CricketPad`,
  `LiveScore` and `ChampionBanner`. If those change, change `court/finalScreens.ts` too.
- Scrolling plays the auction and the final, and their first step says so. Tab reaches a button in each ("Next call", "Next ball") that plays the same
  steps. It only shows while focused, on a row of its own.
- On a wide screen the court sits beside the words. On a tall one it fits itself into the space above them.
- On a phone `vh` is the screen without the address bar and `svh` the one with it. The canvas and the footer have to cover
  the whole screen, so they use `vh`.
- Phones have to scroll through this smoothly. So `runCourt.ts` measures the page when its size changes and not while it
  scrolls, every picture goes to the graphics card before the court shows, and shadows on the floor are flat shapes
  (`court/shade.ts`). The drawing rests a second after the last change: call `wake()` after changing the court without a
  scroll, and have `awake()` in `scene.ts` say what still moves on its own.
- three.js loads after the words. Until then they scroll past like any page, so import from `scene.ts` and `court/` only with `import()`,
  or as a type.
- With reduced motion the court jumps between still scenes. Without WebGL, if a font or the court fails to load, or in a window too small to hold a scene and its
  words (`CRAMPED` in `useCourt.ts`), the page is plain text on blue.
- Window sizes in the media queries are in rem, so someone who turns up their browser's text size gets the layout for a
  smaller window instead of words that run into each other.
- A window that changes height stays at the same stop, with whatever was typed still there.
- Big stamps on the court and in the footer are in capitals, because this typeface's S and C look lowercase at that size.
  A sport's name keeps its small letters, so a first letter C or V is set a little larger instead.

## Lost connection

`<ConnectionNotice>` is mounted once, around the whole app, and tells everyone when nothing is getting through. Only the
landing page and the page for a wrong link go without, since nothing on them is live. Don't add another one to a screen.

- It waits four seconds, because most drops are over by then, and ten for a first connection that is only slow. It
  doesn't count time spent on another tab or app.
- When the wifi stays up but its internet goes, the browser can't tell, and Convex only notices after a minute without
  an answer. Until then a page with a change waiting says "Slow connection", and one without says nothing. A sign-up
  doesn't count, because sending photos takes a while anyway.
- It sits over the page header, above dialogs, and never over a bid or a score button. Toasts move below it. Anything else
  that sticks to the top uses `var(--below-notice, …)`, which follows the height of the notice.
- It replaces the words of anything that is loading, so the two never disagree: `cut-off:invisible` hides them. Work that
  doesn't wait for live data keeps its words, with `<Spinner offline>`.
- It says what the drop means for whoever is looking. Nobody can tell whether a change arrived, so it says "not confirmed
  yet", never "saved" or "not saved".
- Convex keeps changes made without a connection and sends them in order, once each, when it is back. Scoring relies on
  that, so a tap that changes what the next one builds on, such as ending a set or correcting the score, must show at
  once. Starting a match, undoing the start and saving a result still wait for the server, and only Edit result
  can replace a result that somebody else has saved. Leaving the page asks first, except on iPhones, where browsers don't
  allow it.
- The console must not work that way: nobody in the room expects a bid or a sale that lands minutes late. So `useBusy()`
  refuses the tap and says so. A tap already on its way when the connection goes can still land late, and nothing else is
  sent until it has been answered. Only Go off air is always sent, because closing the public link can't wait.
- A tap only counts for what was on screen. A change to the score sends the set or innings as `period`, and two people
  scoring the same set both count. On the console, bids, calls, Undo, Sold, Unsold and Reopen send the player and the bid
  or sale as `seen`. When somebody else has changed that, the server changes nothing and says what is there now. The
  console says nothing if the tap was already carried out, by a double tap or by somebody else pressing the same button.

## Rules

1. **One yellow thing.** `ball` marks the next action on a screen, or the number in front when there
   is a score or a bid to read. Outside the logo and first place, use it once. Never use it as text
   on white. On the console it belongs to the next call, so the price and the calls already made are
   white there. The crowd's screen keeps them yellow. When a player is
   sold the stamp is the yellow thing, so the price turns white.
2. **Blue is the stage.** `court` is for what is happening now: the player up for bidding, the live
   match, the next step. Everything else is white. On a tournament's public pages the colour of its logo takes the place of
   blue.
3. **Red means live or destructive.** `live` is for something happening right now. `destructive` is
   for deleting, a wicket or an error. Red isn't a brand colour, so it still means something when it
   turns up. It is hard to read on blue, so use `<LiveBadge onCourt />` there, which is white with
   red text. A score is never red, even while it is live.
4. **Touch targets are 44px or taller.** The main action sits at the bottom of the screen on phones.
5. **Never rely on colour alone.** Bibs always have the team name beside them. States also have words.
   On blue, bibs get a white edge from `--bib-edge`, so a blue or navy team still stands out. A
   disabled control is grey, never a faded colour. On blue it is a deeper blue instead. If a button can't be used for a while, leave it out.
6. **Say what happens.** Buttons name the action ("Draw matches", not "Submit"). Errors say what to
   do next. Confirm only when something is lost. A double tap must never answer a question it opened. `useConfirm()` sees
   to that. A question that replaces what was on the screen calls `ignoreSecondTap()`.
7. **Motion marks a change.** The bid pops, the SOLD stamp lands, the live dot blinks. Sponsors' boards take turns, below
   everything people came to read. Nothing else moves. A number is never faded out, not even for a frame, and
   reduced-motion settings turn it all off.

## Sharing

There are four places to share from: the live page, the live link panel in a tournament's header and
Home, the Table page, and the sign-up form, from Home or Sign-ups. Each one shares what it is about,
so don't add a button to a match, a team or a card. `shareTournament()` in `helpers/share.ts` picks
the news: the champion, the match in play, the results of the latest knockout round, the table, or
an invitation when nothing has happened yet. `shareRegistration()` invites players to sign up, with
the entry fee and the closing time.

- WhatsApp comes first, because that is where most of our tournaments are organized. Then the link by
  itself, then the other apps, in one row where they fit. "More" is the phone's own share sheet, and only shows where
  there is one.
- Beside the QR code, every button keeps the width its words need and the code takes what is left, up to its full size.
- The menu shows the message before it goes. The live link panel only sends an invitation, or the
  champion once there is one.
- Instagram takes pictures, not links, so it gets `<SharePoster>`: a 9 by 16 picture with a QR code,
  which also works as a WhatsApp status. With sponsors it is `<SponsoredPoster>`, where they get the lower part.
- App colours stay on the buttons that open those apps. WhatsApp green carries ink text, because white
  on it is too faint to read.
- A closed link isn't offered. While a tournament is off air the Table page only saves an image.

## Type

| Class      | Font                                   | Use                                                |
| ---------- | -------------------------------------- | -------------------------------------------------- |
| `.display` | Anybody, 112% wide, 900                | Page titles, stage headlines                       |
| `.heading` | Anybody, 98%, 800                      | Section and card headings, team names on the stage |
| `.figure`  | Anybody, 78% condensed, tabular digits | Every score, price, budget and position            |
| default    | Sofia Sans                             | Everything else, 16px base, 13px minimum           |

Marks on Indian letters reach above and below a line made for English. Cut a name off with `truncate`, which only cuts
the side, or give it `style={lineFit(name)}` with `line-clamp`. `nameFit()` does the same for names in `.display`.

## Shape

Controls have a 10px radius, cards 16px and sheets 24px. There is one shadow, `shadow-float`, for
things that float above the page. Cards use a border instead. Buttons on blue are solid or outlined in
white.

## Sports

The app runs volleyball, cricket, football, basketball, kabaddi and anything else scored in points or
sets. Everything that differs between them lives in [`convex/lib/sports.ts`](convex/lib/sports.ts):
the default rules, squad size, player roles, quick-add buttons and how a level knockout is decided.
To add a sport, add it there, then give it an icon in `SportIcon` and markings in `CourtLines`.

- Never assume one game. Write "match", "score" and "End match", not "goal" or "full time". Words
  that belong to a sport come from its entry in `SPORTS`.
- `<SportProvider>` wraps a tournament and its public pages. Inside it, `<CourtLines />` draws the right
  markings by itself. Outside it, you get sports-hall lines that belong to no single game.
- `<CourtLines>` draws in the right-hand corner from `lg` up, and its long lines carry on to the far
  edges. Keep text out of that corner. Anything that can't move, such as the settings icon, gets a solid blue background so
  the line stops around it.
- There are three ways to score: `points`, `sets` and `innings`. The maths for them is in
  `convex/lib/scoring.ts` and runs on both the server and the phone.

## Components

| Need                              | Use                                   |
| --------------------------------- | ------------------------------------- |
| Next action                       | `<Button variant="ball">`             |
| Ask before losing something       | `useConfirm()`                        |
| Run a mutation and show its error | `attempt()` from `helpers/errors`     |
| Same, on the auction console      | `useBusy()`                           |
| Say the connection is gone        | `<ConnectionNotice>`, already there   |
| Team identity                     | `<TeamBib>` inside `<TeamsProvider>`  |
| Switch views on one screen        | `<Segmented>`                         |
| Page title and one live fact      | `<TitleBand>`                         |
| Match in play, on blue            | `<MatchBand>`                         |
| The top of a public page          | `<Band art="shirt">`, `<Crest>`       |
| Add or change the logo            | `<LogoField>`                         |
| Closing call                      | `<CallTrack>`, `quiet` on the console |
| Knockout                          | `<BracketTree>`, stacked on phones    |
| Form row                          | `<Field>`                             |
| Form others may save meanwhile    | `useEdits()` from `helpers/useEdits`  |
| Group of fields with a heading    | `<FormSection>`                       |
| Settings with a sensible default  | `<Preset>`                            |
| Choose a sport and its rules      | `<SportPicker>`, `<RulesFields>`      |
| Choose a format                   | `<FormatPicker>`                      |
| Player role, with suggestions     | `<RoleInput>`                         |
| Start, score and finish a match   | `useScorePad()`                       |
| Nothing here yet                  | `<EmptyState>`                        |
| List of choices to edit           | `<ChoiceList>`                        |
| Share or edit the sign-up form    | `<InvitePlayers>`, `<SignupForm>`     |
| Where the entry fee goes          | `<PayTo>`                             |
| Squad size that fits the numbers  | `<FitSquads>`                         |
| Still loading                     | `<LoadingNote>`, under a real band    |
| Share a tournament                | `<ShareButton>`, `<ShareOptions>`     |
| Sponsors on a page                | `<SponsorBoards>`                     |
| Sponsors in a saved picture       | `<SponsorSheet>`                      |
| Dialog, or bottom sheet on phones | `<Dialog>`                            |
| Form in a dialog                  | `<FormDialog>`, with `data-unsaved`   |

Convex hides the text of a plain `Error` in production. Throw `ConvexError` for any message a person
should read, in the browser too. `errorMessage()` and `attempt()` show only that text. For any other
error they show the fallback you pass, so say what to do next if there is something to do.

Check amounts and squad sizes with `amountProblem()` from `convex/lib/amounts.ts`, in the form and on the server. Give the
field `step="any"`, or the browser refuses to save an older tournament's fraction that nobody touched.

### Closing a form

A form in a dialog asks "Discard your changes?" when it is closed with something unsaved in it, by a tap outside, Escape,
the close button or Cancel. With nothing entered it closes straight away, and so do dialogs that only show something or
save as you go. `<FormDialog>` does the asking: put `data-unsaved={…}` on the form to say when there is something to lose.
A choice counts too, such as the player who becomes captain, but a search doesn't. Back and Keep playing don't ask, though
they drop what was entered.

A field that uses Escape to cancel its own typing, like the score on the pad, has `data-own-escape`, so the first Escape
leaves the window open.

### Mistakes in a form

The sign-up form is several screens long on a phone, so pressing send takes people to the first question that is wrong.
Follow it when another form gets that long.

- Every wrong question is marked at once. The mark goes away by itself once the answer is right, and never appears
  before the first try.
- The message sits right under the control, so nothing moves under a thumb when it goes away. Under a long list of tick
  boxes it sticks to the bottom of the screen. Use `error` on `<Field>`
  and `invalidProps()` on the control, which ties the two together for a screen reader.
- The page jumps there, near the top of the screen and clear of a phone's keyboard, and focus moves with it. Focus is
  what gets the message read out, so it has no `role="alert"`.
- A problem that isn't about one question, such as too many people sending at once, shows by the send button. A form
  that closes or fills up says so in the notice that sticks to the top, and only there.
- The rules are in `convex/lib/registration.ts` and run on both the phone and the server. A check only the server can do
  names its question with `fail(message, field)`.

## Words

- **On air / Off air**: whether the public link works. This is separate from the stage.
- **Stages**: Setting up, Auction, Matches, Finished.
- **Places**: Home, Squads, Auction, Matches, Table.
- **Captain**: who leads a team. Each team has one, so there are never more captains than teams.
- **Shirt**: what a tournament's public pages wear. On screen it is always "Logo" and "Shirt". In code the whole look is the
  kit, because "shirt" is also the T-shirt size a player is asked for.
- **Title sponsor**: the one sponsor who comes first. Everyone else is just a sponsor, with no other levels.
- **Sign-ups**: people who filled in the registration form. They become players once approved.
- Add a description or a hint only when somebody would get stuck without it. A clear label or button needs none.
- Use sentence case. Say points, not credits. Say sold and unsold, not won and passed.
