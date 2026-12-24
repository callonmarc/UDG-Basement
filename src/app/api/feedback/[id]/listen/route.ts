import { requireProfile } from "../../../../../lib/api";
import { int, json, readBody } from "../../../../../lib/http";
import { startFeedbackListen } from "../../../../../lib/queries";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  try {
    await startFeedbackListen(id, ctx.profile.id, Math.min(60, int((await readBody(request)).heard, 0)));
    return json({ ok: true, startedAt: Date.now() });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not start." }, 400);
  }
}
