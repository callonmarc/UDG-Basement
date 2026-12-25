import { after } from "next/server";
import { actorFromRequest, profileForActor } from "../../../lib/auth";
import { csrfOk } from "../../../lib/csrf";
import { bad, json, readBody, str } from "../../../lib/http";
import { clientKey, rateLimitStore } from "../../../lib/rate-limit";
import { sendContact } from "../../../lib/reports";
import { CONTACT_TOPICS } from "../../../lib/types";

/** Open to people without an account: whoever's song got stolen may not have one. */
export async function POST(request: Request) {
  if (!csrfOk(request)) return bad("Bad request.", 403);
  if (!(await rateLimitStore(`contact:${clientKey(request)}`, 5, 60 * 60 * 1000))) return bad("That's a lot of messages. Try again in an hour.", 429);
  const body = await readBody(request);
  const topic = CONTACT_TOPICS.find((item) => item === body.topic);
  const note = str(body.note, 2000);
  const link = str(body.link, 500);
  const contact = str(body.contact, 200);
  if (!topic) return bad("Pick what it's about.");
  if (!note) return bad("Say what's going on.");
  if (topic === CONTACT_TOPICS[0]) {
    if (!link) return bad("Say which song or clip it is.");
    if (!contact) return bad("Leave a way to reach you.");
    if (body.mine !== true) return bad("Check the box that says it's yours.");
  }
  const actor = await actorFromRequest(request);
  const profile = actor ? await profileForActor(actor) : null;
  after(await sendContact({ topic, reporterId: profile?.id ?? null, link, note, contact }));
  return json({ ok: true });
}
