import { bad } from "../../../../../lib/http";
import { fileLink } from "../../../../../lib/leave";
import { clipFile } from "../../../../../lib/queries";

/** Saves a clip's video, for browsers that can't do it from the player. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const clip = await clipFile((await params).id);
  if (!clip) return bad("That's gone.", 404);
  return new Response(null, { status: 302, headers: { location: await fileLink(clip.url, clip.title), "cache-control": "private, no-store" } });
}
