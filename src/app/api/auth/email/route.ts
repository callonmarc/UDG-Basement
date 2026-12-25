import { csrfOk } from "../../../../lib/csrf";
import { bad, json, readBody, str } from "../../../../lib/http";
import { clientKey, rateLimitStore } from "../../../../lib/rate-limit";
import { confirmEmail } from "../../../../lib/recover";

/** Takes a tap on the page. Some inboxes open every link by themselves, which shouldn't count as a yes. */
export async function POST(request: Request) {
  if (!csrfOk(request)) return bad("Bad request.", 403);
  if (!(await rateLimitStore(`confirm:${clientKey(request)}`, 30, 10 * 60 * 1000))) return bad("Too many tries. Wait a few minutes.", 429);
  const done = await confirmEmail(str((await readBody(request)).token, 100));
  if (done === "old") return bad("That link is used up or too old. Send a new one from settings.", 410);
  if (done === "taken") return bad("That email is already on another account.", 409);
  return json({ ok: true, username: done.username });
}
