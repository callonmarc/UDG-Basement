import { after } from "next/server";
import { requireProfile } from "../../../lib/api";
import { bad, int, json, readBody, str } from "../../../lib/http";
import { mediaUrl } from "../../../lib/media";
import { tell } from "../../../lib/news";
import { createPost } from "../../../lib/queries";
import { refuseWords } from "../../../lib/words";

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  const text = str(body.body, 2000);
  const kind = body.kind === "triller" ? "triller" : "talk";
  const clipUrl = kind === "triller" ? mediaUrl(body.clipUrl, "video") : null;
  if (!text) return bad("Say something first.");
  const song = str(body.song, 80);
  const refused = refuseWords(text, song);
  if (refused) return bad(refused);
  if (kind === "triller" && !clipUrl) return bad("Upload a clip or drop a video URL.");
  const clipSeconds = int(body.clipSeconds, 0);
  const news = await createPost({
    userId: ctx.profile.id,
    stage: ctx.profile.stage,
    body: text,
    kind,
    clipUrl,
    startSecond: Math.max(0, int(body.startSecond, 0)),
    clipSeconds: kind === "triller" && clipSeconds > 0 ? clipSeconds : null,
    song,
    coverUrl: kind === "triller" ? mediaUrl(body.coverUrl) : null,
    beatId: kind === "triller" ? str(body.beatId, 60) : "",
  });
  if (news) {
    const title = `${ctx.profile.displayName} hopped on ${news.title}`;
    after(() => tell({ to: news.userId, from: ctx.profile, kind: "hops", title, body: "Tap to watch.", url: "/inbox?tab=activity" }));
  }
  return json({ ok: true });
}
