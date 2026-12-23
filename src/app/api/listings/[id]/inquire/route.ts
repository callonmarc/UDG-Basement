import { requireProfile } from "../../../../../lib/api";
import { json, readBody, str } from "../../../../../lib/http";
import { createInquiry } from "../../../../../lib/queries";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  try {
    await createInquiry(id, ctx.profile.id, str((await readBody(request)).note, 400));
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not send." }, 400);
  }
}
