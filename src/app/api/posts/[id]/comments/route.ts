import { after } from "next/server";
import { requireProfile } from "../../../../../lib/api";
import { bad, json, readBody, str } from "../../../../../lib/http";
import { tellComment } from "../../../../../lib/news";
import { addComment } from "../../../../../lib/queries";
import { refuseWords } from "../../../../../lib/words";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const text = str((await readBody(request)).body, 1000);
  if (!text) return bad("Write a comment.");
  const refused = refuseWords(text);
  if (refused) return bad(refused);
  try {
    await addComment(id, ctx.profile.id, text);
    after(() => tellComment(id, ctx.profile, text));
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not comment." }, 400);
  }
}
