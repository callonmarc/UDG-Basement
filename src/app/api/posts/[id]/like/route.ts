import { after } from "next/server";
import { requireProfile } from "../../../../../lib/api";
import { json } from "../../../../../lib/http";
import { tellLike } from "../../../../../lib/news";
import { toggleLike } from "../../../../../lib/queries";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  try {
    const liked = await toggleLike(id, ctx.profile.id);
    if (liked) after(() => tellLike(id, ctx.profile));
    return json({ liked });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not like." }, 400);
  }
}
