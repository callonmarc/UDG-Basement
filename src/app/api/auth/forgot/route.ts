import { after } from "next/server";
import { csrfOk } from "../../../../lib/csrf";
import { canEmail } from "../../../../lib/email";
import { bad, json, readBody, str } from "../../../../lib/http";
import { clientKey, rateLimitStore } from "../../../../lib/rate-limit";
import { sendReset } from "../../../../lib/recover";

export async function POST(request: Request) {
  if (!csrfOk(request)) return bad("Bad request.", 403);
  if (!(await rateLimitStore(`forgot:${clientKey(request)}`, 6, 60 * 60 * 1000))) return bad("That's a lot of tries. Wait an hour.", 429);
  const who = str((await readBody(request)).who, 254);
  if (who.length < 3) return bad("Type your username or email.");
  if (!canEmail()) return bad("Email isn't turned on yet. Talk to us and we'll get you back in.", 503);
  // Sent after the answer, so how long it takes doesn't give away whether the account is real.
  after(() => sendReset(who));
  return json({ ok: true });
}
