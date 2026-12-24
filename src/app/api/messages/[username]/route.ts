import { after } from "next/server";
import { requireProfile } from "../../../../lib/api";
import { bad, json, readBody, str } from "../../../../lib/http";
import { markDirectSeen, sendDirectMessage } from "../../../../lib/messages";
import { notify } from "../../../../lib/push";
import { findProfileByUsername } from "../../../../lib/queries";

type Params = { params: Promise<{ username: string }> };

export async function POST(request: Request, { params }: Params) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { profile } = ctx;
  const to = await findProfileByUsername((await params).username, profile.stage);
  if (!to) return bad("That person is gone.", 404);
  const body = str((await readBody(request)).body, 1000);
  if (!body) return bad("Write something first.");
  try {
    await sendDirectMessage(profile, to, body);
  } catch (error) {
    return bad(error instanceof Error ? error.message : "Could not send.");
  }
  after(() => notify(to.id, { title: profile.displayName, body, url: `/messages/${profile.username}` }));
  return json({ ok: true });
}

/** Marks the chat read. */
export async function PATCH(request: Request, { params }: Params) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const other = await findProfileByUsername((await params).username, ctx.profile.stage);
  if (other) await markDirectSeen(ctx.profile.id, other.id);
  return json({ ok: true });
}
