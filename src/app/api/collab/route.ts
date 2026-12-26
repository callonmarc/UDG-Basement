import { requireProfile } from "../../../lib/api";
import { bad, json, readBody, str } from "../../../lib/http";
import { sendCollab } from "../../../lib/scene";
import { refuseWords } from "../../../lib/words";

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  const kind = body.kind === "beat" ? "beat" : "collab";
  const note = str(body.note, 280);
  const refused = refuseWords(note);
  if (refused) return bad(refused);
  try {
    await sendCollab(ctx.profile.id, str(body.username, 20), ctx.profile.stage, kind, note);
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not send." }, 400);
  }
}
