import { requireProfile } from "../../../lib/api";
import { bad, httpsUrl, json, readBody, str } from "../../../lib/http";
import { createPost } from "../../../lib/queries";

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  const text = str(body.body, 2000);
  const kind = body.kind === "triller" ? "triller" : "talk";
  const clipUrl = kind === "triller" ? httpsUrl(body.clipUrl) : null;
  if (!text) return bad("Say something first.");
  if (kind === "triller" && !clipUrl) return bad("Drop a clip URL for a triller post.");
  await createPost({
    userId: ctx.profile.id,
    stage: ctx.profile.stage,
    body: text,
    kind,
    clipUrl,
  });
  return json({ ok: true });
}
