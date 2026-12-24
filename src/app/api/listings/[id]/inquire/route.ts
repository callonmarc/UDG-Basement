import { after } from "next/server";
import { requireProfile } from "../../../../../lib/api";
import { json, readBody, str } from "../../../../../lib/http";
import { notify } from "../../../../../lib/push";
import { createInquiry } from "../../../../../lib/queries";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  try {
    const note = str((await readBody(request)).note, 400);
    const news = await createInquiry(id, ctx.profile.id, note);
    if (news) {
      const title = `${ctx.profile.displayName} wants ${news.listingTitle}`;
      after(() => notify(news.userId, { title, body: note || "Tap to answer.", url: "/inbox" }));
    }
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not send." }, 400);
  }
}
