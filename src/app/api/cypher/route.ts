import { requireProfile } from "../../../lib/api";
import { setCypherBeat } from "../../../lib/cypher";
import { json, readBody, str } from "../../../lib/http";

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  if (!ctx.actor.isAdmin) return json({ error: "Admins only." }, 403);
  try {
    await setCypherBeat(ctx.profile.stage, str((await readBody(request)).listingId, 60));
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not change it." }, 400);
  }
}
