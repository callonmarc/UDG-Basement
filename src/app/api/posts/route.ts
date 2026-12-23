import { requireProfile } from "../../../lib/api";
import { bad, int, json, readBody, str } from "../../../lib/http";
import { mediaUrl } from "../../../lib/media";
import { createPost } from "../../../lib/queries";

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  const text = str(body.body, 2000);
  const kind = body.kind === "triller" ? "triller" : "talk";
  const clipUrl = kind === "triller" ? mediaUrl(body.clipUrl, "video") : null;
  if (!text) return bad("Say something first.");
  if (kind === "triller" && !clipUrl) return bad("Upload a clip or drop a video URL.");
  const clipSeconds = int(body.clipSeconds, 0);
  await createPost({
    userId: ctx.profile.id,
    stage: ctx.profile.stage,
    body: text,
    kind,
    clipUrl,
    startSecond: Math.max(0, int(body.startSecond, 0)),
    clipSeconds: kind === "triller" && clipSeconds > 0 ? clipSeconds : null,
    song: str(body.song, 80),
  });
  return json({ ok: true });
}
