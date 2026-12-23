import { headers } from "next/headers";
import { getIdentity } from "../../../../cursor/identity";
import { json } from "../../../lib/http";
import { searchAll } from "../../../lib/queries";
import { stageOf } from "../../../lib/session";

export async function GET(request: Request) {
  const identity = await getIdentity(await headers());
  const stage = identity.verified ? stageOf(identity) : "production";
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return json({ people: [], listings: [], tracks: [] });
  return json(await searchAll(stage, q.slice(0, 60)));
}
