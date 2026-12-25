import { requireProfile } from "../../../../../lib/api";
import { bad, json, readBody } from "../../../../../lib/http";
import { mediaUrl } from "../../../../../lib/media";
import { addCover } from "../../../../../lib/queries";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const coverUrl = mediaUrl((await readBody(request)).coverUrl);
  if (!coverUrl) return bad("Upload the picture.");
  try {
    await addCover(id, ctx.profile.id, coverUrl);
    return json({ ok: true });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "Could not save it.");
  }
}
