import { cookies } from "next/headers";
import { SESSION_COOKIE, SESSION_DAYS, sessionCookieOptions } from "../../../../lib/auth";
import { csrfOk } from "../../../../lib/csrf";
import { json, readBody, str } from "../../../../lib/http";
import { verifyPassword } from "../../../../lib/password";
import { createSession, findAccountByUsername } from "../../../../lib/queries";
import { clientKey, rateLimit } from "../../../../lib/rate-limit";
import { slugifyUsername } from "../../../../lib/format";

export async function POST(request: Request) {
  if (!csrfOk(request)) return json({ error: "Bad request." }, 403);
  if (!rateLimit(`login:${clientKey(request)}`, 12, 10 * 60 * 1000)) {
    return json({ error: "Too many tries. Wait a few minutes." }, 429);
  }
  const body = await readBody(request);
  const username = slugifyUsername(str(body.username, 20));
  const password = typeof body.password === "string" ? body.password : "";
  const account = username ? await findAccountByUsername(username) : null;
  const ok = account ? await verifyPassword(password, account.password_hash) : false;
  if (!account || !ok) return json({ error: "Wrong username or password." }, 401);
  const sessionId = await createSession(account.id, SESSION_DAYS);
  (await cookies()).set(SESSION_COOKIE, sessionId, sessionCookieOptions());
  return json({ ok: true, username: account.username });
}
