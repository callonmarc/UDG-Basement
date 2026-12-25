import { requireProfile } from "../../../../lib/api";
import { bad, json, readBody } from "../../../../lib/http";
import { readQuiet, setQuiet } from "../../../../lib/news";
import { NEWS_KINDS } from "../../../../lib/types";

export async function GET(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  return json({ quiet: await readQuiet(ctx.profile.id) });
}

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  const kind = NEWS_KINDS.find((item) => item.id === body.kind);
  if (!kind) return bad("Can't change that.");
  return json({ quiet: await setQuiet(ctx.profile.id, kind.id, body.quiet === true) });
}
