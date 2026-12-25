# Going Once

Runs a sports tournament from the player auction to the final table. Organizers work in `/admin`, and spectators
follow one public link. Next.js and React on Vercel, Convex for data, WorkOS for sign-in.

Agents write nearly all of this code, and one person has to read it. Aim for code they can follow the first time.

- [README.md](README.md): setup, roles and routes.
- [DESIGN.md](DESIGN.md): how screens look, which components to use, and the words we use. Read it before any UI change,
  and update it when you change what it describes.

## Where things go

- `convex/`: the public queries and mutations. `convex/lib/` holds the rules they share. The ones that don't touch the
  database, such as scoring and bid steps, also run in the browser, so import them there instead of writing them again.
- `components/<area>/`: UI by area, with its own hooks beside it. `components/ui/` is for pieces with no tournament in them.
- `helpers/`: what the UI needs that isn't a component.
- `proxy.ts`: which sections need sign-in. Add new private ones there.

## Check your work

```bash
npm run lint
npx tsc --noEmit
npx tsc -p convex --noEmit         # the backend with its own settings, as the deploy checks it
npm test
npx prettier --check AGENTS.md     # put the files you changed here
```

GitHub runs neither lint nor the tests, so run them yourself. `npm run format` rewrites the whole repo, including files
that aren't yours.

## Code

- **Do what was asked, in the smallest change that fully does it.** No options, parameters or fallbacks for later. Put
  other problems you notice in your final message, not in the diff.
- **Look before you write.** Search `convex/lib/`, `helpers/` and the component table in DESIGN.md first. Logic that must
  stay the same everywhere lives in one place, like `refundTeam` and `clearLot` in `convex/lib/players.ts`. Lines that
  only look alike can stay apart. Copies you found but didn't need to touch go in your final message.
- **One job per function and per file.** Once a function needs headings inside it, split it. From about 400 lines, a new
  job gets its own file, the way `components/auction/` has one for each part of the console. A small addition to what a
  long file already does can stay there. Splitting that file is a pull request of its own.
- **Delete what your change leaves behind**: exports, props, types, styles, comments. Search for each name, because lint
  and the type check don't report unused exports.
- **Check input where it enters, then trust it.** The browser checks a form to help people. The mutation checks access,
  ownership and the rules again, against current data. After that, a guard for something that can't happen only makes the
  reader look for the case where it does.
- **Name things in full, with the words in DESIGN.md.** Single letters are for one-line callbacks only.
- **More than two outcomes need an `if` chain, a lookup or a function**, not nested ternaries.
- **Take types from the source**: `Doc`, `Infer` or `FunctionReturnType`, as in `components/auction/types.ts`. Don't copy a
  type, or use a cast to silence a mismatch.
- **Comment only what the code can't say**: why it is done this way, or a rule from outside. One or two lines. What the
  code used to do belongs in the pull request. When you change behaviour, fix the comments that describe it.

## React

- Keep in state only what you can't work out from props, a query or other state. `components/auction/useNextBid.ts`
  remembers what was typed and works out the rest while rendering.
- Use an effect only to connect to something outside React: a timer, a browser event, a subscription. Change a
  component's `key` when everything in it should start over.
- Use `useMemo`, `useCallback` or `memo` only when something needs the same reference, or you measured a slow render.
- Load data on the server where the first screen needs it (`app/live/page.tsx`), and put `'use client'` as far down as
  it goes.

## Speed

- A Convex query runs again for everyone watching it whenever anything it read changes. Keep what changes with every bid
  or point in a small query of its own, like `liveTicker` beside `liveBoard` in `convex/auction.ts`. Before you add a
  read to a query, check what else will now make it run.
- Under `/admin/[tournamentId]`, look in `useTournament()` before adding a query. `useTournamentQuery()` keeps its query
  running after you leave the tab, so use it for tabs people come back to, and `useQuery()` for the rest.
- Load big libraries with `import()` when they are needed, as `helpers/exportImage.ts` does.
- Measure before and after you make something faster, and put the numbers in the pull request. If it doesn't clearly save
  waiting, downloads or server work, keep the simpler code.

## Changing the backend

Older tournaments, and pages opened before the deploy, keep using it. A new field on an existing table, or a new argument
to an existing public function, starts out optional. Don't rename or remove fields, arguments or return values that are in use.

## Tests

- Test the rules that would hurt if they broke: money, squads, scores, who may do what. Call the public functions, as in
  `convex/auction.test.ts`.
- A bug in a rule or a helper gets a test that fails without the fix. If the bug is only in the browser, show it before
  and after in the running app. Tests run in `convex/` and `helpers/` only. Don't move code into a helper just to test it.
- Test helpers with tricky cases, like `helpers/useEdits.test.ts`.
- Don't test wording, styling, or that a library works. Don't repeat a case another test covers.
- Look for the test file that already covers the area before you start a new one.

## Delivering work

1. One issue per pull request. Branch from the latest `origin/main` and target `main`, never another open branch: the
   owner squash merges, which breaks stacked branches.
2. Try the change in the running app at laptop and phone size, including what sits next to it.
3. Have a separate agent review the final diff: Claude Opus 5.6 at high effort or GPT-6.3 Astra at medium. Fix what is
   right, and have it look again if a fix changes behaviour.
4. Then open the pull request. The owner merges. Agents never do.

If a change has nothing to run, such as this file, skip step 2 and say so.

## Pull requests

Fill in [the template](.github/pull_request_template.md). `gh pr create --body` skips it, so copy it yourself. The owner
should get the point from the first lines and the pictures.

- **Title:** what changes for people, as a plain sentence. It becomes the commit on `main`.
- **Length:** under 250 words. Leave out how the code works, lists of every case you tried, and the story of the review.
- **Pictures:** before and after for anything visible, on laptop and phone, with the same data in both. Add a GIF when the
  point is movement, loading or a sequence. GitHub doesn't play videos linked from a branch.
- **Credits:** required, with model, effort and tool, for writing and for reviewing. Name every model that did a real
  part. Write only what you know was used, and say so if you can't tell. An agent often can't see its own effort, so tell
  it the model and effort when you hand it work.

Pictures live on the `screenshots` branch, one folder per pull request, never on your own branch:

```bash
pictures=$(mktemp -d)
git fetch origin screenshots && git worktree add --detach "$pictures" origin/screenshots
# put your files in a new folder, "$pictures/<pr-name>", then:
git -C "$pictures" add . && git -C "$pictures" commit -m "Add pictures for <pr-name>"
git -C "$pictures" push origin HEAD:screenshots &&  # if someone else pushed first, rebase and push again
  git -C "$pictures" rev-parse HEAD &&              # the commit to link to
  git worktree remove "$pictures"
```

Link them by that commit, so later changes can't break them:
`https://raw.githubusercontent.com/KanishkValechha/Going-once/<commit>/<pr-name>/<file>`. Leave the `vercel.json` on that
branch alone. It stops Vercel from building it.

<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->
