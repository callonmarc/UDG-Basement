import { requireProfile } from "../../../../../lib/api";
import { bad, json, readBody, str } from "../../../../../lib/http";
import { addInquiryMessage } from "../../../../../lib/queries";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const body = str((await readBody(request)).body, 1000);
  if (!body) return bad("Write something first.");
  try {
    await addInquiryMessage(id, ctx.profile.id, body);
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not send." }, 400);
  }
}
