# UDG Basement

Underground networking for artists, producers, writers, DJs, and engineers.

## What it does

- **Home** — talk posts and triller clips.
- **Features** — sell a verse or post a free open. Buyers see how you get paid.
- **Beats** — paid leases or free packs, same payout setup. Post up to 20 at once. Free beats download right away. Paid beats play a short preview; the full file unlocks when the seller marks the request paid.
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

## Files

Songs, videos and pictures can live in Cloudflare R2 instead of Blob. It has 10 GB free, and playing files doesn't cost extra data. Until the keys below are set, everything stays in Blob.

1. In Cloudflare, open **R2** and turn it on. Create a bucket named `udg-files`.
2. In the bucket's **Settings → Custom Domains**, add `files.udgbasement.com`. Wait until it says **Active**.
3. In the same Settings, under **CORS Policy**, paste this:

   ```json
   [
     {
       "AllowedOrigins": ["*"],
       "AllowedMethods": ["GET", "HEAD", "PUT"],
       "AllowedHeaders": ["content-type", "cache-control"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

4. Back on the R2 page, open **Manage API Tokens** and create one with **Object Read & Write**, only for `udg-files`. It shows the keys once.
5. In Vercel → Settings → Environment Variables, set these for **Production**, marked sensitive: `R2_ENDPOINT` (the link ending in `r2.cloudflarestorage.com`), `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`. A different bucket name or domain goes in `R2_BUCKET` and `R2_PUBLIC_URL`.
6. Redeploy. New uploads now go to Cloudflare.
7. On the admin page, under storage: **check for leftovers**, then **test Cloudflare**, then **move files to Cloudflare**. Moving copies the files, so the old ones stay in Vercel until you clear them out there.

Leave Blob connected until everything's moved. A new upload falls back to it if Cloudflare can't take the file. A deleted file can stay open to people who have its link for about 5 minutes.

## Email

Password reset emails go out through [Resend](https://resend.com). Until this is set up everything else works, and the admin page can still make a reset link by hand.

1. In Resend, add your domain and put the records it gives you in your DNS. Wait until it says **Verified**.
2. Make an API key with **Sending access** only.
3. In Vercel → Settings → Environment Variables, set `RESEND_API_KEY` to that key, for **Production** only, and mark it sensitive.
4. Emails come from `UDG <noreply@udgbasement.com>`. If you verified a different domain or a subdomain, set `EMAIL_FROM` to an address on it.
5. Redeploy.

## iPhone app

`ios/` is a real iPhone app around the live site, so most changes to the site show up in it without a new version. It adds notifications, vibration, the phone's own save menu, icon shortcuts, UDG links that open in the app, music with the phone locked, and a screen for no signal.

- The app's browser says `UDGApp/`, which is how the site knows (`src/lib/in-app.ts`). Nothing is for sale in there, because Apple wants its own payments for that. The website still sells like normal.
- `.github/workflows/iphone.yml` builds and tests it on a pretend iPhone whenever `ios/` changes. No Mac needed.
- The app's ID is `com.udgbasement.app`.

For notifications, and links that open the app:

1. On developer.apple.com, add the ID `com.udgbasement.app` with **Push Notifications** and **Associated Domains** turned on.
2. Under **Keys**, make one with **Apple Push Notifications service (APNs)** turned on. It downloads once, so keep the `.p8` file somewhere safe.
3. In Vercel → Settings → Environment Variables, for **Production** only, set `APPLE_TEAM_ID` (under Membership details), `APNS_KEY_ID` (next to the key) and `APNS_KEY` (everything inside the `.p8` file, marked sensitive).
4. Redeploy. Until then the app works, but the notifications switch stays hidden and links open in Safari.

To put the app on TestFlight:

1. In App Store Connect, go to **Apps → + → New App** and pick the ID `com.udgbasement.app`.
2. Go to **Users and Access → Integrations → App Store Connect API → Team Keys** and make a key with **Admin** access. Anything less can't sign the app. Its `.p8` file downloads once, and it's not the same one as the notifications key.
3. In GitHub → Settings → Secrets and variables → Actions, add these secrets: `APPLE_TEAM_ID`, `ASC_KEY_ID` (next to the key), `ASC_ISSUER_ID` (above the list of keys) and `ASC_KEY` (everything inside the `.p8` file).
4. In GitHub → Actions → **Send to TestFlight**, tap **Run workflow**. It sends what's on `main` and says when it's ready.

Changes to the site don't need a new build. Changes in `ios/` do.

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
