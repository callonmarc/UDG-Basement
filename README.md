# UDG Basement

Underground networking for artists, producers, writers, DJs, and engineers.

## What it does

- **Home** — talk posts and triller clips.
- **Features** — sell a verse or post a free open. Buyers see how you get paid.
- **Beats** — paid leases or free packs, same payout setup. Paid beats play a short preview; the full file unlocks when the seller marks the request paid.
- **Feedback** — post one song. Then listen to the 20 seconds someone else picked and leave a comment or emoji before you can post another.
- **Shows** — locked until the room has traction. You can ping your city.
- **Accounts** — join with a username and password. Set how you get paid (Cash App, PayPal, Venmo, Zelle, or DMs). The app does not process cards.

## Local development

```bash
npm install
npm run dev
```

Local runs use PGlite (no Postgres required).

## Run it on your own host (not Grok Build)

GitHub keeps the code. The live app should run on a host you control, with your own Postgres. People then open *your* URL and join with a username and password. No Grok Build sign-in.

The usual setup for this Next.js app:

1. Create a free Postgres database at [Neon](https://neon.tech) (or any Postgres host). Copy the connection string.
2. Go to [Vercel](https://vercel.com), import the `callonmarc/UDG-Basement` GitHub repo.
3. In the Vercel project, add environment variable `DATABASE_URL` (the Postgres URL). If Neon gives you a pooled URL and a direct URL, put pooled in `DATABASE_URL` and direct in `DATABASE_URL_UNPOOLED`.
4. Deploy. Your app is at something like `https://udg-basement.vercel.app`.
5. Later, attach your own domain in Vercel.

After that, people use your site, not GitHub and not Grok Build.

Video, audio, and profile photo uploads on Vercel need a **Blob** store: Vercel project → Storage → Create Database → Blob (pick **Public**, and add the read-write token if you see that checkbox). Connecting a store does **not** email you. Open **Deployments**, open the latest Production deploy, **⋯ → Redeploy**. Locally, files save under `.uploads/`.

## Admin

There is no separate admin password. Use your normal account. Admin belongs to one account ID, so changing usernames can't move it to anyone else.

1. Open your database's SQL editor (in Neon: your project → **SQL Editor**) and run this with the username you log in with. It lists your account and every account that has the old `is_admin` flag:

   ```sql
   select id, username, is_admin, created_at, disabled_at
   from accounts
   where is_admin or lower(username) = lower('YOUR_USERNAME');
   ```

2. Check that `created_at` matches when you joined, then copy the `id` from your row. (The `id` in `/api/me` is your profile ID, not this one.)
3. In Vercel, open the project → Settings → Environment Variables. Set `ADMIN_ACCOUNT_ID` to that `id`. Set `ADMIN_USERNAME` to your username, which stops anyone else from signing up with it or renaming to it.
4. Redeploy.
5. Log in with that account. Open the more menu and tap **admin**, or go to `/admin`.

If `ADMIN_ACCOUNT_ID` is missing or wrong, nobody is admin. Fix it in Vercel and redeploy.

The app ignores the old `is_admin` flag. To clear it from every account except yours:

```sql
update accounts set is_admin = false
where is_admin and id <> 'YOUR_ACCOUNT_ID';
```

Reports and messages from the contact page (including "that's my song, take it down") are at the top. From there you can disable an account, or delete a post, listing, or feedback clip. A disabled account cannot log in.
