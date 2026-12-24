# Going Once design system: Hard court

A painted blue court, white line markings and one bright yellow ball. Admins can see every piece
rendered at `/internal/design-system`. Tokens live in [`app/globals.css`](app/globals.css).

## Who it is for

| Person     | Device                    | What they need                                       |
| ---------- | ------------------------- | ---------------------------------------------------- |
| Auctioneer | Laptop, sometimes a phone | Record a bid in one tap without looking for the team |
| Scorer     | Phone, outdoors, one hand | Add a point without zooming or typing                |
| Spectator  | Phone, or a projector     | See the bid or the score at a glance, no sign-in     |
| Organizer  | Phone or laptop           | Know the next step                                   |

The theme is light on purpose. Dark screens are hard to read in daylight.

## Rules

1. **One yellow thing.** `ball` marks the single next action on a screen, or the leading number on
   a blue panel. Use it as a fill. Never use it as text on white.
2. **Blue panels are the stage.** `.court` with `<CourtLines />` is for what is happening now: the
   player up for bidding, the live match, the next step. Everything else sits on white cards.
3. **Red means live or destructive.** `live` is for something happening right now. `destructive` is
   for deleting. Don't use either for decoration.
4. **Touch targets are 44px or taller.** The main action sits at the bottom of the screen on phones.
5. **Never rely on colour alone.** Bibs always have the team name beside them. States also have words.
6. **Say what happens.** Buttons name the action ("Draw matches", not "Submit"). Errors say what to
   do next. Confirm only when something is lost.
7. **Motion marks a change.** The bid pops, the SOLD stamp lands, the live dot blinks. Nothing else
   moves, and reduced-motion settings turn it all off.

## Type

| Class      | Font                                   | Use                                                |
| ---------- | -------------------------------------- | -------------------------------------------------- |
| `.display` | Anybody, 112% wide, 900                | Page titles, stage headlines                       |
| `.heading` | Anybody, 98%, 800                      | Section and card headings, team names on the stage |
| `.figure`  | Anybody, 78% condensed, tabular digits | Every score, price, budget and position            |
| default    | Sofia Sans                             | Everything else, 16px base, 13px minimum           |

## Shape

Controls have a 10px radius, cards 16px and sheets 24px. There is one shadow, `shadow-float`, for
things that float above the page. Cards use a border instead.

## Sports

The app runs volleyball, cricket, football, basketball, kabaddi and anything else scored in points or
sets. Everything that differs between them lives in [`convex/lib/sports.ts`](convex/lib/sports.ts):
the default rules, squad size, player roles, quick-add buttons and how a level knockout is decided.
To add a sport, add it there, then give it an icon in `SportIcon` and markings in `CourtLines`.

- Never assume one game. Write "match", "score" and "End match", not "goal" or "full time". Words
  that belong to a sport come from its entry in `SPORTS`.
- `<SportProvider>` wraps a tournament and its live page. Inside it, `<CourtLines />` draws the right
  markings by itself. Outside it, you get sports-hall lines that belong to no single game.
- Keep court lines to the right of a panel, or along its edges, so they don't run through text.
- There are three ways to score: `points`, `sets` and `innings`. The maths for them is in
  `convex/lib/scoring.ts` and runs on both the server and the phone.

## Components

| Need                              | Use                                  |
| --------------------------------- | ------------------------------------ |
| Next action                       | `<Button variant="ball">`            |
| Ask before losing something       | `useConfirm()`                       |
| Run a mutation and show its error | `attempt()` from `helpers/errors`    |
| Team identity                     | `<TeamBib>` inside `<TeamsProvider>` |
| Switch views on one screen        | `<Segmented>`                        |
| Form row                          | `<Field>`                            |
| Choose a sport and its rules      | `<SportPicker>`, `<RulesFields>`     |
| Player role, with suggestions     | `<RoleInput>`                        |
| Start, score and finish a match   | `useScorePad()`                      |
| Nothing here yet                  | `<EmptyState>`                       |
| Dialog, or bottom sheet on phones | `<Dialog>`                           |

Convex hides the text of a plain `Error` in production. Throw `ConvexError` for any message a person
should read.

## Words

- **On air / Off air**: whether the public link works. This is separate from the stage.
- **Stages**: Setting up, Auction, Matches, Finished.
- **Places**: Home, Squads, Auction, Matches, Table.
- Use sentence case. Say points, not credits. Say sold and unsold, not won and passed.
