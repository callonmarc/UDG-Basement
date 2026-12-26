import { after } from "next/server";
import { requireProfile } from "../../../../../lib/api";
import { bad, json, readBody, str } from "../../../../../lib/http";
import { notify } from "../../../../../lib/push";
import { addInquiryMessage } from "../../../../../lib/queries";
import { refuseWords } from "../../../../../lib/words";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const body = str((await readBody(request)).body, 1000);
  if (!body) return bad("Write something first.");
  const refused = refuseWords(body);
  if (refused) return bad(refused);
  try {
    const news = await addInquiryMessage(id, ctx.profile.id, body);
    after(() => notify(news.userId, { title: `${ctx.profile.displayName} · ${news.listingTitle}`, body, url: "/inbox" }));
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not send." }, 400);
  }
}
