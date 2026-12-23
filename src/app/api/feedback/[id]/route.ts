import { requireProfile } from "../../../../lib/api";
import { json } from "../../../../lib/http";
import { deleteFeedbackTrack } from "../../../../lib/queries";

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  try {
    await deleteFeedbackTrack(id, ctx.profile.id, ctx.actor.isAdmin);
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not delete." }, 400);
  }
}
