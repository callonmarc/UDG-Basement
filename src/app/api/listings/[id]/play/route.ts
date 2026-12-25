import { actorFromRequest } from "../../../../../lib/auth";
import { csrfOk } from "../../../../../lib/csrf";
import { bad, json } from "../../../../../lib/http";
import { clientKey, rateLimitStore } from "../../../../../lib/rate-limit";
import { addPlay } from "../../../../../lib/stats";

/** Anybody listening counts, with or without an account. The same person counts again after a few hours. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!csrfOk(request)) return bad("Bad request.", 403);
  const { id } = await params;
  const actor = await actorFromRequest(request);
  const who = actor?.sub ?? clientKey(request);
  if (!(await rateLimitStore(`plays:${who}`, 120, 10 * 60 * 1000))) return bad("Slow down.", 429);
  if (await rateLimitStore(`play:${id.slice(0, 80)}:${who}`, 1, 6 * 60 * 60 * 1000)) await addPlay(id, actor?.sub ?? null);
  return json({ ok: true });
}
