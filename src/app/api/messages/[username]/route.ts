import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { requireProfile } from "../../../../lib/api";
import { messageWords } from "../../../../lib/format";
import { bad, int, json, readBody, str } from "../../../../lib/http";
import { mediaUrl } from "../../../../lib/media";
import { markDirectSeen, markTyping, readChat, sendDirectMessage, setMuted, type NewMessage } from "../../../../lib/messages";
import { notify } from "../../../../lib/push";
import { findProfileByUsername } from "../../../../lib/queries";
import { rateLimitStore } from "../../../../lib/rate-limit";
import type { MessageKind } from "../../../../lib/types";
import { refuseWords } from "../../../../lib/words";

type Params = { params: Promise<{ username: string }> };

const CHAT = { name: "chat", most: 500 };
const FILES: MessageKind[] = ["image", "video", "audio", "voice"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function GET(request: Request, { params }: Params) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const other = await findProfileByUsername((await params).username, ctx.profile.stage);
  if (!other || other.id === ctx.profile.id) return bad("That person is gone.", 404);
  return json(await readChat(ctx.profile.id, other.id, str(new URL(request.url).searchParams.get("before"), 60)));
}

export async function POST(request: Request, { params }: Params) {
  const ctx = await requireProfile(request, CHAT);
  if (ctx instanceof Response) return ctx;
  const { profile } = ctx;
  const to = await findProfileByUsername((await params).username, profile.stage);
  if (!to) return bad("That person is gone.", 404);
  const input = await readBody(request);
  const message = readMessage(input);
  if (typeof message === "string") return bad(message);
  if (!(await rateLimitStore(`dm:${profile.id}`, 150, 10 * 60 * 1000))) return bad("Slow down a second.", 429);
  let tell = false;
  try {
    tell = await sendDirectMessage(profile, to, message);
  } catch (error) {
    return bad(error instanceof Error ? error.message : "Could not send.");
  }
  if (tell) {
    const words = messageWords(message);
    after(() =>
      notify(to.id, {
        title: profile.displayName,
        body: message.kind === "text" ? words : `sent you a ${words}`,
        url: `/messages/${profile.username}`,
      }),
    );
  }
  return json({ ok: true });
}

function readMessage(input: Record<string, unknown>): NewMessage | string {
  // An app that was open since before this existed doesn't send one.
  const id = str(input.id, 40) || randomUUID();
  if (!UUID.test(id)) return "Could not send.";
  const listingId = str(input.listingId, 60);
  const postId = str(input.postId, 60);
  const kind = listingId ? "beat" : postId ? "clip" : FILES.find((item) => item === input.kind) ?? "text";
  const url = FILES.includes(kind) ? mediaUrl(input.mediaUrl) : null;
  if (FILES.includes(kind) && !url) return "That file didn't make it. Try again.";
  const body = kind === "text" ? str(input.body, 2000) : kind === "audio" ? str(input.body, 120) : "";
  if (kind === "text" && !body) return "Write something first.";
  const refused = refuseWords(body);
  if (refused) return refused;
  const peaks = str(input.peaks, 60);
  return {
    id,
    kind,
    body,
    mediaUrl: url,
    seconds: Math.min(3600, Math.max(0, int(input.seconds))),
    peaks: kind === "voice" && /^\d+$/.test(peaks) ? peaks : "",
    replyTo: str(input.replyTo, 60),
    listingId,
    postId: listingId ? "" : postId,
  };
}

/** Marks the chat read, says you're typing, or turns its notifications off or on. */
export async function PATCH(request: Request, { params }: Params) {
  const ctx = await requireProfile(request, CHAT);
  if (ctx instanceof Response) return ctx;
  const other = await findProfileByUsername((await params).username, ctx.profile.stage);
  if (!other) return bad("That person is gone.", 404);
  const input = await readBody(request);
  if (typeof input.muted === "boolean") {
    try {
      await setMuted(ctx.profile.id, other.id, input.muted);
    } catch (error) {
      return bad(error instanceof Error ? error.message : "Could not update.");
    }
  } else if (input.typing === true) await markTyping(ctx.profile.id, other.id);
  else await markDirectSeen(ctx.profile.id, other.id);
  return json({ ok: true });
}
