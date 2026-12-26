import { cookies } from "next/headers";
import { after } from "next/server";
import { accountSub, SESSION_COOKIE, SESSION_DAYS, sessionCookieOptions } from "../../../../lib/auth";
import { csrfOk } from "../../../../lib/csrf";
import { json, readBody, str } from "../../../../lib/http";
import { askEmail, readEmail } from "../../../../lib/recover";
import { hashPassword } from "../../../../lib/password";
import {
  createAccount,
  createSession,
  upsertProfile,
  usernameTaken,
} from "../../../../lib/queries";
import { clientKey, rateLimitStore } from "../../../../lib/rate-limit";
import { slugifyUsername } from "../../../../lib/format";
import { refuseName, refuseWords } from "../../../../lib/words";

export async function POST(request: Request) {
  if (!csrfOk(request)) return json({ error: "Bad request." }, 403);
  if (!(await rateLimitStore(`signup:${clientKey(request)}`, 8, 60 * 60 * 1000))) {
    return json({ error: "Too many signups from here. Try later." }, 429);
  }
  const body = await readBody(request);
  const displayName = str(body.displayName, 40);
  const username = slugifyUsername(str(body.username, 20));
  const password = typeof body.password === "string" ? body.password : "";
  if (displayName.length < 2) return json({ error: "Need a name." }, 400);
  if (username.length < 3) return json({ error: "Username needs at least 3 letters or numbers." }, 400);
  if (password.length < 8) return json({ error: "Password needs at least 8 characters." }, 400);
  if (password.length > 200) return json({ error: "Password is too long." }, 400);
  const refused = refuseWords(displayName) || refuseName(username);
  if (refused) return json({ error: refused }, 400);
  const producer = body.as === "producer";
  const email = readEmail(body.email);
  if (!email && str(body.email, 254)) return json({ error: "That doesn't look like an email." }, 400);
  if (await usernameTaken(username, "production")) {
    return json({ error: "That username is taken." }, 409);
  }
  const account = await createAccount(username, await hashPassword(password));
  await upsertProfile({
    identitySub: accountSub(account.id),
    stage: "production",
    username,
    displayName,
    role: producer ? "Producer" : "Artist",
    bio: "",
    location: "",
    genres: [],
    payoutMethod: "dm",
    payoutHandle: "",
    // Off the producer link they go straight to uploading. The rest can wait.
    onboarded: producer,
  });
  if (email) after(() => askEmail(account.id, account.username, email));
  const sessionId = await createSession(account.id, SESSION_DAYS);
  (await cookies()).set(SESSION_COOKIE, sessionId, sessionCookieOptions());
  return json({ ok: true, username });
}
