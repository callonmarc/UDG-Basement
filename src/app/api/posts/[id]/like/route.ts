import { requireProfile } from "../../../../../lib/api";
import { json } from "../../../../../lib/http";
import { toggleLike } from "../../../../../lib/queries";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const liked = await toggleLike(id, ctx.profile.id);
  return json({ liked });
}
