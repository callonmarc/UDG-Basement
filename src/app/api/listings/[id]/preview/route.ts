import { requireProfile } from "../../../../../lib/api";
import { bad, json, readBody } from "../../../../../lib/http";
import { mediaUrl } from "../../../../../lib/media";
import { addListingPreview } from "../../../../../lib/queries";

/** Older paid beats have no preview file, so the seller's browser makes one and saves it here. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const previewUrl = mediaUrl((await readBody(request)).previewUrl);
  if (!previewUrl) return bad("Upload the preview.");
  try {
    await addListingPreview(id, ctx.profile.id, previewUrl, ctx.actor.isAdmin);
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not save the preview." }, 400);
  }
}
