import { after } from "next/server";
import { requireProfile } from "../../../../../lib/api";
import { bad, json, readBody } from "../../../../../lib/http";
import { deleteFiles } from "../../../../../lib/leave";
import { reactToMessage, unsendMessage } from "../../../../../lib/messages";
import { findProfileByUsername } from "../../../../../lib/queries";
import { CHAT_EMOJIS } from "../../../../../lib/types";

type Params = { params: Promise<{ username: string; id: string }> };

const CHAT = { name: "chat", most: 500 };

/** Reacts to a message. An empty emoji takes the reaction off. */
export async function PUT(request: Request, { params }: Params) {
  const ctx = await requireProfile(request, CHAT);
  if (ctx instanceof Response) return ctx;
  const { username, id } = await params;
  const other = await findProfileByUsername(username, ctx.profile.stage);
  if (!other) return bad("That person is gone.", 404);
  const { emoji } = await readBody(request);
  if (emoji !== "" && !CHAT_EMOJIS.some((item) => item === emoji)) return bad("Pick one of the reactions.");
  try {
    await reactToMessage(ctx.profile, other, id, String(emoji));
    return json({ ok: true });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "Could not react.");
  }
}

export async function DELETE(request: Request, { params }: Params) {
  const ctx = await requireProfile(request, CHAT);
  if (ctx instanceof Response) return ctx;
  const files = await unsendMessage(ctx.profile.id, (await params).id);
  after(() => deleteFiles(files));
  return json({ ok: true });
}
