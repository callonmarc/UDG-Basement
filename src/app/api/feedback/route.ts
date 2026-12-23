import { requireProfile } from "../../../lib/api";
import { bad, httpsUrl, int, json, readBody, str } from "../../../lib/http";
import { createFeedbackTrack } from "../../../lib/queries";

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  const title = str(body.title, 80);
  const audioUrl = httpsUrl(body.audioUrl);
  if (!title) return bad("Name the song.");
  if (!audioUrl) return bad("Paste an audio URL (mp3, wav, or a direct file link).");
  try {
    await createFeedbackTrack({
      userId: ctx.profile.id,
      stage: ctx.profile.stage,
      title,
      audioUrl,
      startSecond: Math.max(0, int(body.startSecond, 0)),
      prompt: str(body.prompt, 400),
    });
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not post." }, 400);
  }
}
