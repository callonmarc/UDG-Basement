import { requireProfile } from "../../../lib/api";
import { bad, int, json, readBody, str } from "../../../lib/http";
import { mediaUrl } from "../../../lib/media";
import { createFeedbackTrack } from "../../../lib/queries";
import { refuseWords } from "../../../lib/words";

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  const title = str(body.title, 80);
  const audioUrl = mediaUrl(body.audioUrl);
  // Left out unless they want a vote between two versions.
  const secondUrl = body.secondUrl ? mediaUrl(body.secondUrl) : "";
  if (!title) return bad("Name the song.");
  const prompt = str(body.prompt, 400);
  const refused = refuseWords(title, prompt);
  if (refused) return bad(refused);
  if (!audioUrl) return bad("Upload a file (mp3, wav, m4a) or paste a direct audio URL.");
  if (secondUrl === null) return bad("That second version didn't upload. Try it again.");
  try {
    await createFeedbackTrack({
      userId: ctx.profile.id,
      stage: ctx.profile.stage,
      title,
      audioUrl,
      startSecond: Math.max(0, int(body.startSecond, 0)),
      clipSeconds: int(body.clipSeconds, 20) >= 30 ? 30 : 20,
      secondUrl,
      prompt,
    });
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not post." }, 400);
  }
}
