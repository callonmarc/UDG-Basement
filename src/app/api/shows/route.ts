import { requireProfile } from "../../../lib/api";
import { json, readBody, str } from "../../../lib/http";
import { saveShowInterest } from "../../../lib/queries";

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  await saveShowInterest(ctx.profile.id, str(body.city, 80), str(body.note, 400));
  return json({ ok: true });
}
