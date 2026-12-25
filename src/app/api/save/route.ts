import { requireProfile } from "../../../lib/api";
import { bad, json, readBody, str } from "../../../lib/http";
import { setSaved } from "../../../lib/queries";

export async function POST(request: Request) {
  const ctx = await requireProfile(request, { name: "save", most: 200 });
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  const id = str(body.id, 80);
  if (!id || (body.kind !== "post" && body.kind !== "listing")) return bad("Can't save that.");
  const on = body.on === true;
  try {
    await setSaved(body.kind, id, ctx.profile.id, on);
    return json({ saved: on });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "Could not save it.");
  }
}
