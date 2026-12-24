import { actorFromRequest, profileForActor } from "../../../lib/auth";
import { requireProfile } from "../../../lib/api";
import { json } from "../../../lib/http";
import { markActivitySeen, markRequestsSeen, unreadCounts } from "../../../lib/messages";

export async function GET(request: Request) {
  const actor = await actorFromRequest(request);
  const profile = actor ? await profileForActor(actor) : null;
  return json(profile ? await unreadCounts(profile.id) : { activity: 0, requests: 0, messages: 0 });
}

/** Opening the requests or activity side of the inbox marks it read. */
export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const activity = new URL(request.url).searchParams.get("side") === "activity";
  await (activity ? markActivitySeen : markRequestsSeen)(ctx.profile.id);
  return json({ ok: true });
}
