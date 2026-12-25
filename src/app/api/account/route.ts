import { cookies } from "next/headers";
import { after } from "next/server";
import { actorFromRequest, SESSION_COOKIE, sessionCookieOptions } from "../../../lib/auth";
import { csrfOk } from "../../../lib/csrf";
import { bad, json, readBody } from "../../../lib/http";
import { deleteAccount, deleteFiles } from "../../../lib/leave";
import { verifyPasswordOrDummy } from "../../../lib/password";
import { accountPassword } from "../../../lib/queries";
import { rateLimitStore } from "../../../lib/rate-limit";

/** Gone for good, so it takes the password even though they're signed in. */
export async function DELETE(request: Request) {
  if (!csrfOk(request)) return bad("Bad request.", 403);
  const actor = await actorFromRequest(request);
  if (!actor?.accountId) return bad("Sign in first.", 401);
  if (actor.isAdmin) return bad("This is the admin account. Make somebody else admin first.", 403);
  if (!(await rateLimitStore(`leave:${actor.accountId}`, 8, 10 * 60 * 1000))) return bad("Too many tries. Wait a few minutes.", 429);
  const { password } = await readBody(request);
  const right = await verifyPasswordOrDummy(typeof password === "string" ? password : "", await accountPassword(actor.accountId));
  if (!right) return bad("That's not your password.", 403);
  const files = await deleteAccount(actor.accountId);
  after(() => deleteFiles(files));
  (await cookies()).set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  return json({ ok: true });
}
