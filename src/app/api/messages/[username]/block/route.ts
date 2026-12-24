import { requireProfile } from "../../../../../lib/api";
import { bad, json, readBody } from "../../../../../lib/http";
import { setBlocked } from "../../../../../lib/messages";
import { findProfileByUsername } from "../../../../../lib/queries";

export async function POST(request: Request, { params }: { params: Promise<{ username: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const other = await findProfileByUsername((await params).username, ctx.profile.stage);
  if (!other) return bad("That person is gone.", 404);
  try {
    await setBlocked(ctx.profile.id, other.id, (await readBody(request)).on === true);
    return json({ ok: true });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "Could not update.");
  }
}
