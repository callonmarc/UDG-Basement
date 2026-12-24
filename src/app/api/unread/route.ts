import { actorFromRequest, profileForActor } from "../../../lib/auth";
import { requireProfile } from "../../../lib/api";
import { json } from "../../../lib/http";
import { markRequestsSeen, unreadCounts } from "../../../lib/messages";

export async function GET(request: Request) {
  const actor = await actorFromRequest(request);
  const profile = actor ? await profileForActor(actor) : null;
  return json(profile ? await unreadCounts(profile.id) : { requests: 0, messages: 0 });
}

/** Opening the requests page marks them read. */
export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  await markRequestsSeen(ctx.profile.id);
  return json({ ok: true });
}
