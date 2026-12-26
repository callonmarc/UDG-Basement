import { requireProfile } from "../../../lib/api";
import { bad, int, json, readBody, str } from "../../../lib/http";
import { mediaUrl } from "../../../lib/media";
import { createListing } from "../../../lib/queries";
import { FEATURE_SLOTS, type FeatureSlot } from "../../../lib/types";
import { refuseWords } from "../../../lib/words";

function slotOf(value: unknown): FeatureSlot {
  return FEATURE_SLOTS.includes(value as FeatureSlot) ? (value as FeatureSlot) : "verse";
}

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  const kind = body.kind === "beat" || body.kind === "song" ? body.kind : "feature";
  const fileUrl = mediaUrl(body.fileUrl);
  const previewUrl = mediaUrl(body.previewUrl);
  const clipSeconds = int(body.clipSeconds, 20) >= 30 ? 30 : 20;
  const previewStart = Math.max(0, int(body.previewStart, 0));
  let title = str(body.title, 80);
  let project = "";
  let genre = "";
  if (kind === "song") {
    if (!fileUrl) return bad("Upload the song.");
    if (!title) return bad("Name the song.");
  } else if (kind === "beat") {
    if (!fileUrl) return bad("Upload the beat.");
    if (!title) return bad("Name the beat.");
    if (int(body.price, 0) > 0 && (!previewUrl || previewUrl === fileUrl)) return bad("The preview didn't upload. Try again.");
  } else {
    const side = body.side === "offer" ? "offer" : "need";
    const slot = slotOf(body.slot);
    project = side;
    genre = slot;
    const who = side === "need" ? "Need" : "Offering";
    title = title || (slot === "adlibs" ? `${who} adlibs` : `${who} a ${slot}`);
  }
  const description = str(body.description, 800);
  const mood = str(body.mood, 24);
  const refused = refuseWords(title, description, mood);
  if (refused) return bad(refused);
  // Songs can't be sold yet.
  const dollars = kind === "song" ? 0 : int(body.price, 0);
  const bpm = int(body.bpm, 0);
  const id = await createListing({
    userId: ctx.profile.id,
    stage: ctx.profile.stage,
    kind,
    title,
    project,
    description,
    genre,
    priceCents: dollars > 0 ? Math.max(100, dollars * 100) : null,
    bpm: bpm >= 40 && bpm <= 240 ? bpm : null,
    musicalKey: str(body.musicalKey, 8) || null,
    licenseType: kind === "song" ? (body.download === true ? "free" : "stream") : dollars > 0 ? "lease" : "free",
    mood,
    previewUrl: kind === "song" ? null : previewUrl,
    fileUrl,
    previewStart: kind === "song" ? 0 : previewStart,
    // When the phone couldn't tell how long it is, the player finds out.
    clipSeconds: kind === "song" ? Math.min(3600, Math.max(0, int(body.seconds, 0))) || 3600 : clipSeconds,
    coverUrl: kind === "song" ? mediaUrl(body.coverUrl) : null,
    availability: "Open",
  });
  return json({ ok: true, id });
}
