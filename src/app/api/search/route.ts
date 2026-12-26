import { actorFromRequest, profileForActor } from "../../../lib/auth";
import { json } from "../../../lib/http";
import { searchAll } from "../../../lib/queries";
import { clientKey, rateLimit } from "../../../lib/rate-limit";

export async function GET(request: Request) {
  if (!rateLimit(`search:${clientKey(request)}`, 40, 60 * 1000)) {
    return json({ error: "Slow down." }, 429);
  }
  const actor = await actorFromRequest(request);
  const stage = actor?.stage ?? "production";
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return json({ people: [], listings: [], tracks: [] });
  const result = await searchAll(stage, q.slice(0, 60), actor ? ((await profileForActor(actor))?.id ?? null) : null);
  return json({
    people: result.people.map((person) => ({
      ...person,
      payoutHandle: "",
      payoutMethod: "dm",
    })),
    listings: result.listings,
    tracks: result.tracks,
  });
}
