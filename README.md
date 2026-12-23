# UDG Basement

Underground networking for artists, producers, writers, DJs, and engineers.

## What it does

- **Home** — talk posts and triller clips.
- **Features** — sell a verse or post a free open. Buyers see how you get paid.
- **Beats** — paid leases or free packs, same payout setup.
- **Feedback** — post one song. Then listen to the 20 seconds someone else picked and leave a comment or emoji before you can post another.
- **Shows** — locked until the room has traction. You can ping your city.
- **Account** — username, role, and how you receive payment (Cash App, PayPal, Venmo, Zelle, or DMs). The app does not process cards.

## Local development

```bash
npm install
npm run dev
```

Local runs use PGlite (no Postgres required). The published app gets a Postgres database from Grok Build.

Private/team publishes use Grok Build sign-in. There is no separate login page. Locally the viewer is simulated (`cursor/identity.dev.ts`).
