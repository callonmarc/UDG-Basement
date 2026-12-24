import { requireProfile } from "../../../lib/api";
import { json, readBody, str } from "../../../lib/http";
import { mediaUrl } from "../../../lib/media";
import { geocodePlace } from "../../../lib/geo";
import { createShow } from "../../../lib/scene";
import { saveShowInterest } from "../../../lib/queries";

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  if (body.city && !body.title) {
    await saveShowInterest(ctx.profile.id, str(body.city, 80), str(body.note, 400));
    return json({ ok: true });
  }
  const city = str(body.city, 80);
  const point = city ? await geocodePlace(city) : null;
  try {
    await createShow({
      userId: ctx.profile.id,
      stage: ctx.profile.stage,
      title: str(body.title, 80),
      flyerUrl: mediaUrl(body.flyerUrl) ?? "",
      city,
      venue: str(body.venue, 80),
      startsAt: str(body.startsAt, 40),
      lat: point?.lat ?? null,
      lng: point?.lng ?? null,
    });
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not post the show." }, 400);
  }
}
