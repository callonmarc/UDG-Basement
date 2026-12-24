import { requireProfile } from "../../../../../lib/api";
import { int, json, readBody, str } from "../../../../../lib/http";
import { addListingComment } from "../../../../../lib/scene";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const body = await readBody(request);
  try {
    await addListingComment(id, ctx.profile.id, str(body.body, 280), int(body.atSecond, 0));
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not comment." }, 400);
  }
}
