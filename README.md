# Welcome to your Convex + Next.js + WorkOS AuthKit app

This is a [Convex](https://convex.dev/) project migrated to use WorkOS AuthKit for authentication.

After the initial setup (<2 minutes) you'll have a working full-stack app using:

- Convex as your backend (database, server logic)
- [React](https://react.dev/) as your frontend (web page interactivity)
- [Next.js](https://nextjs.org/) for optimized web hosting and page routing
- [Tailwind](https://tailwindcss.com/) for building great looking accessible UI
- [WorkOS AuthKit](https://authkit.com/) for authentication

## Get started

1. Clone this repository and install dependencies:

   ```bash
   npm install
   ```

2. Set up your environment variables:
   ```bash
   cp .env.local.example .env.local
   ```
3. Configure WorkOS AuthKit:
   - Create a [WorkOS account](https://workos.com/)
   - Get your Client ID and API Key from the WorkOS dashboard
   - In the WorkOS dashboard, add `http://localhost:3000/callback` as a redirect URI
   - Generate a secure password for cookie encryption (minimum 32 characters)
   - Update your `.env.local` file with these values

4. Configure Convex:

   ```bash
   npx convex dev
   ```

   This will:
   - Set up your Convex deployment
   - Add your Convex URL to `.env.local`
   - Open the Convex dashboard

   Then configure WorkOS authentication in Convex:

   ```bash
   npx convex auth add workos
   ```

   This creates `convex/auth.config.ts` with WorkOS integration

5. Run the development server:

   ```bash
   npm run dev
   ```

   This starts both the Next.js frontend and Convex backend in parallel

6. Open [http://localhost:3000](http://localhost:3000) to see your app

## Going Once

Going Once runs a tournament from the player auction to the final table. Organizers sell players to
teams, draw the matches and keep the score. Spectators follow along on one public link.

### Sports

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

### Grant admin access

Access is invite-only. Make the first admin from the command line:

```bash
npx convex run users:grantRole '{"email":"you@example.com","role":"admin"}'
```

That person gets admin access when they sign in with that email. After that, admins add people at
`/internal`.

### Running several at once

Up to three tournaments can be on air at the same time, across everyone using the site. With three on
air, creating another or putting another on air asks you to finish one first. The number is
`MAX_ON_AIR` in `convex/lib/limits.ts`.

### Who can do what

- **Admins** see every tournament and manage people.
- **Organizers and scorers**, added in a tournament's settings, can run its auction and update its
  scores. They can also score from the live link while signed in.
- **Spectators** open the live link without signing in. They can only watch.

### Routes

- `/admin`: your tournaments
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

### Design

Read [DESIGN.md](DESIGN.md) before changing the UI.

## WorkOS AuthKit Setup

This app uses WorkOS AuthKit for authentication. Key features:

- **Redirect-based authentication**: Users are redirected to WorkOS for sign-in/sign-up
- **Session management**: Automatic token refresh and session handling
- **Route protection**: Routes are protected using Next.js Proxy
- **Client and server hooks**: `useAuth()` for client components, `withAuth()` for server components

## Learn more

To learn more about developing your project with Convex, check out:

- The [Tour of Convex](https://docs.convex.dev/get-started) for a thorough introduction to Convex principles.
- The rest of [Convex docs](https://docs.convex.dev/) to learn about all Convex features.
- [Stack](https://stack.convex.dev/) for in-depth articles on advanced topics.

## Join the community

Join thousands of developers building full-stack apps with Convex:

- Join the [Convex Discord community](https://convex.dev/community) to get help in real-time.
- Follow [Convex on GitHub](https://github.com/get-convex/), star and contribute to the open-source implementation of Convex.
