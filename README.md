# Going Once

Going Once runs a tournament from the player auction to the final table. Organizers sell players to
teams, draw the matches and keep the score. Spectators follow along on one public link.

It is built with [Next.js](https://nextjs.org/) and React, with [Convex](https://docs.convex.dev/) for the
data and [WorkOS AuthKit](https://workos.com/docs/authkit) for sign-in.

## Set it up

You need Node.js 20.19 or newer. If you use Node.js 22, it has to be 22.12 or newer.

```bash
npm install
npx convex dev
```

The first time, choose to log in to Convex and use a cloud deployment, because Convex doesn't set up sign-in for
a local one. It then creates your own development backend and sets up WorkOS for it. The settings the app needs go
into `.env.local`, and [`.env.local.example`](.env.local.example) shows what they are. When it says the functions
are ready, stop it.

### Make the first admin

Access is invite-only, so give yourself access from the command line:

```bash
npx convex run users:grantRole '{"email":"you@example.com","role":"admin"}'
```

You get admin access when you sign in with that email. After that, admins add people at `/internal`.

### Sign in on previews

Every pull request gets its own site on Vercel, with its own empty Convex backend. All previews share one WorkOS
environment, separate from production, so you create your account there once. Open a preview by its branch link, the one
in Vercel's comment on the pull request. Sign-in always returns to that address. Signing out takes you to the live site.

This is set up once:

1. In Convex, open any deployment, then Settings, Integrations, WorkOS. Create a shared AuthKit environment.
2. In Convex, under Project Settings, add these default environment variables for **Preview only**:
   `WORKOS_CLIENT_ID` and `WORKOS_API_KEY` from that environment, and `PREVIEW_ADMIN_EMAIL`, the one email that becomes
   an admin on new previews.
3. In Vercel, `WORKOS_CLIENT_ID` and `WORKOS_API_KEY` must differ between Production and Preview. If one entry covers
   both, edit it to untick Preview and **leave its value alone**, because production uses it. Then add both again for
   **Preview only**, with the values from step 1.

If a preview says you're not on the list, or was made before this setup, delete its deployment in Convex. Then merge
`main` into the branch and push, or redeploy it in Vercel if it is up to date.

## Commands

| Command          | What it does                                                                     |
| ---------------- | -------------------------------------------------------------------------------- |
| `npm run dev`    | Runs the app at [localhost:3000](http://localhost:3000), and the backend with it |
| `npm test`       | Runs the tests                                                                   |
| `npm run lint`   | Checks the code for mistakes                                                     |
| `npm run format` | Formats every file                                                               |
| `npm run build`  | Makes a production build, which `npm start` runs                                 |

[AGENTS.md](AGENTS.md) has the type checks and the rules for changing the code.

## Sports

You pick the sport when you create a tournament. That fills in the usual rules, which you can change
before you create it or later in Settings.

| Sport      | Default match                    | Win | Level teams are split by            |
| ---------- | -------------------------------- | --- | ----------------------------------- |
| Volleyball | Best of 3 sets to 25, last to 15 | 2   | Set difference, then points         |
| Cricket    | 10 overs a side, 10 wickets      | 2   | Net run rate                        |
| Football   | Goals                            | 3   | Goal difference                     |
| Basketball | Points, with +2 and +3 buttons   | 2   | Score difference                    |
| Kabaddi    | Points, with +2 and +3 buttons   | 2   | Score difference                    |
| Another    | Points or sets, your choice      | 2   | Score difference, or set difference |

A draw or tie is worth 1. A level knockout match asks who won the penalties, super over or tiebreak.
You can't switch between points, sets and overs once a match has a score. Tournaments created before
sports were added keep plain points and 2 for a win.

## Running several at once

Up to three tournaments can be on air at the same time, across everyone using the site. With three on
air, creating another or putting another on air asks you to finish one first. The number is
`MAX_ON_AIR` in `convex/lib/limits.ts`.

## Who can do what

- **Admins** see every tournament and manage people.
- **Organizers and scorers**, added in a tournament's settings, can run its auction and update its
  scores. They can also score from the live link while signed in.
- **Spectators** open the live link without signing in. They can only watch.

## Routes

- `/admin`: your tournaments
- `/admin/new`: the questions for a new tournament
- `/admin/[tournamentId]`: tournament home, with the next step
- `/admin/[tournamentId]/squads`: teams, players, sign-ups and captains
- `/admin/[tournamentId]/auction`: the auctioneer's console
- `/admin/[tournamentId]/matches`: draw matches and keep the score
- `/admin/[tournamentId]/table`: standings and downloads
- `/admin/[tournamentId]/settings`: sport, rules, format, budgets, scorers and the live link
- `/live?token=…`: the public live screen. `&view=table` opens it on the table
- `/register?token=…`: the public registration form. Sign-ups join the player pool once an organizer
  approves them, under Squads
- `/internal`: people and roles, admins only
- `/internal/design-system`: every design system component, admins only

## Design

Read [DESIGN.md](DESIGN.md) before changing the UI.
