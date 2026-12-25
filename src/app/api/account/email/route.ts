import { after } from "next/server";
import { actorFromRequest } from "../../../../lib/auth";
import { csrfOk } from "../../../../lib/csrf";
import { canEmail } from "../../../../lib/email";
import { bad, json, readBody } from "../../../../lib/http";
import { verifyPasswordOrDummy } from "../../../../lib/password";
import { accountPassword } from "../../../../lib/queries";
import { rateLimitStore } from "../../../../lib/rate-limit";
import { askEmail, dropEmail, readEmail } from "../../../../lib/recover";

/** An email can take over the account, so changing it takes the password. */
async function owner(request: Request) {
  if (!csrfOk(request)) return bad("Bad request.", 403);
  const actor = await actorFromRequest(request);
  if (!actor?.accountId) return bad("Sign in first.", 401);
  if (!(await rateLimitStore(`email:${actor.accountId}`, 10, 60 * 60 * 1000))) return bad("Too many tries. Wait an hour.", 429);
  const body = await readBody(request);
  const right = await verifyPasswordOrDummy(typeof body.password === "string" ? body.password : "", await accountPassword(actor.accountId));
  if (!right) return bad("That's not your password.", 403);
  return { id: actor.accountId, username: actor.name, body };
}

export async function POST(request: Request) {
  const me = await owner(request);
  if (me instanceof Response) return me;
  const email = readEmail(me.body.email);
  if (!email) return bad("That doesn't look like an email.");
  if (!canEmail()) return bad("Email isn't turned on yet. Try again later.", 503);
  after(() => askEmail(me.id, me.username, email));
  return json({ ok: true, email });
}

export async function DELETE(request: Request) {
  const me = await owner(request);
  if (me instanceof Response) return me;
  await dropEmail(me.id);
  return json({ ok: true });
}
