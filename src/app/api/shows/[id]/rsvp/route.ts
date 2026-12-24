import { requireProfile } from "../../../../../lib/api";
import { json } from "../../../../../lib/http";
import { toggleShowRsvp } from "../../../../../lib/scene";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  try {
    const going = await toggleShowRsvp(id, ctx.profile.id);
    return json({ ok: true, going });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not RSVP." }, 400);
  }
}
