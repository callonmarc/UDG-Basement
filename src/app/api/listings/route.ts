import { requireProfile } from "../../../lib/api";
import { bad, httpsUrl, int, json, readBody, str } from "../../../lib/http";
import { createListing } from "../../../lib/queries";

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  const kind = body.kind === "beat" ? "beat" : "feature";
  const title = str(body.title, 80);
  if (!title) return bad("Give it a title.");
  const paid = Boolean(body.paid);
  const dollars = int(body.price, 0);
  await createListing({
    userId: ctx.profile.id,
    stage: ctx.profile.stage,
    kind,
    title,
    project: str(body.project, 80),
    description: str(body.description, 800),
    genre: str(body.genre, 40),
    priceCents: paid ? Math.max(100, dollars * 100) : null,
    bpm: kind === "beat" ? Math.max(0, int(body.bpm, 0)) || null : null,
    musicalKey: kind === "beat" ? str(body.musicalKey, 16) || null : null,
    licenseType: kind === "beat" ? str(body.licenseType, 40) || null : null,
    previewUrl: httpsUrl(body.previewUrl),
    availability: str(body.availability, 40) || "Open",
  });
  return json({ ok: true });
}
