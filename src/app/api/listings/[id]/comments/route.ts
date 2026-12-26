import { after } from "next/server";
import { requireProfile } from "../../../../../lib/api";
import { bad, int, json, readBody, str } from "../../../../../lib/http";
import { tellListingNote } from "../../../../../lib/news";
import { addListingComment } from "../../../../../lib/scene";
import { refuseWords } from "../../../../../lib/words";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const body = await readBody(request);
  const text = str(body.body, 280);
  const refused = refuseWords(text);
  if (refused) return bad(refused);
  try {
    await addListingComment(id, ctx.profile.id, text, int(body.atSecond, 0));
    after(() => tellListingNote(id, ctx.profile, text));
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not comment." }, 400);
  }
}
