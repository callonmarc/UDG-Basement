import { cookies } from "next/headers";
import { after } from "next/server";
import { SESSION_COOKIE, SESSION_DAYS, sessionCookieOptions } from "../../../../lib/auth";
import { csrfOk } from "../../../../lib/csrf";
import { bad, json, readBody, str } from "../../../../lib/http";
import { hashPassword } from "../../../../lib/password";
import { createSession } from "../../../../lib/queries";
import { clientKey, rateLimitStore } from "../../../../lib/rate-limit";
import { resetWorks, spendReset, tellChanged } from "../../../../lib/recover";

const OLD = "That link is used up or too old. Get a new one.";

export async function POST(request: Request) {
  if (!csrfOk(request)) return bad("Bad request.", 403);
  if (!(await rateLimitStore(`reset:${clientKey(request)}`, 30, 10 * 60 * 1000))) return bad("Too many tries. Wait a few minutes.", 429);
  const body = await readBody(request);
  const token = str(body.token, 100);
  const username = token ? await resetWorks(token) : null;
  if (!username) return bad(OLD, 410);
  // The page asks first, to say whose password it is.
  if (body.password === undefined) return json({ username });
  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < 8) return bad("Password needs at least 8 characters.");
  if (password.length > 200) return bad("Password is too long.");
  const account = await spendReset(token, await hashPassword(password));
  if (!account) return bad(OLD, 410);
  after(() => tellChanged(account));
  (await cookies()).set(SESSION_COOKIE, await createSession(account.id, SESSION_DAYS), sessionCookieOptions());
  return json({ ok: true, username: account.username });
}
