import { requireProfile } from "../../../lib/api";
import { json } from "../../../lib/http";
import { listConversations, listNewPeople } from "../../../lib/messages";

/** Who you can send something to: people you write with first, then people you follow. */
export async function GET(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const [chats, people] = await Promise.all([listConversations(ctx.profile.id), listNewPeople(ctx.profile.id)]);
  return json({ people: [...chats.map((chat) => chat.person), ...people] });
}
