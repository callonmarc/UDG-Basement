import { after } from "next/server";
import { requireProfile } from "../../../lib/api";
import { bad, json, readBody, str } from "../../../lib/http";
import { tellFollow } from "../../../lib/news";
import { toggleFollow } from "../../../lib/queries";

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const username = str((await readBody(request)).username, 20);
  if (!username) return bad("Missing username.");
  try {
    const following = await toggleFollow(ctx.profile.id, username, ctx.profile.stage);
    if (following) after(() => tellFollow(username, ctx.profile.stage, ctx.profile));
    return json({ following });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not follow." }, 400);
  }
}
