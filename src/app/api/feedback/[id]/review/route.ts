import { requireProfile } from "../../../../../lib/api";
import { json, readBody, str } from "../../../../../lib/http";
import { submitFeedbackReview } from "../../../../../lib/queries";
import { FEEDBACK_EMOJIS } from "../../../../../lib/types";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const body = await readBody(request);
  const reactionRaw = str(body.reaction, 8);
  const reaction = (FEEDBACK_EMOJIS as readonly string[]).includes(reactionRaw) ? reactionRaw : null;
  const pick = body.pick === "first" || body.pick === "second" ? body.pick : null;
  try {
    await submitFeedbackReview({
      trackId: id,
      reviewerId: ctx.profile.id,
      body: str(body.body, 800),
      reaction,
      pick,
    });
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not send." }, 400);
  }
}
