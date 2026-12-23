import { requireProfile } from "../../../lib/api";
import { bad, int, json, readBody, str } from "../../../lib/http";
import { mediaUrl } from "../../../lib/media";
import { createListing } from "../../../lib/queries";

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  const kind = body.kind === "beat" ? "beat" : "feature";
  const title = str(body.title, 80);
  if (!title) return bad("Give it a title.");
  const fileUrl = mediaUrl(body.fileUrl);
  const previewUrl = mediaUrl(body.previewUrl);
  if (kind === "beat" && !fileUrl) return bad("Upload the beat.");
  const dollars = int(body.price, 0);
  await createListing({
    userId: ctx.profile.id,
    stage: ctx.profile.stage,
    kind,
    title,
    project: "",
    description: str(body.description, 800),
    genre: "",
    priceCents: dollars > 0 ? Math.max(100, dollars * 100) : null,
    bpm: null,
    musicalKey: null,
    licenseType: null,
    previewUrl,
    fileUrl,
    availability: "Open",
  });
  return json({ ok: true });
}
