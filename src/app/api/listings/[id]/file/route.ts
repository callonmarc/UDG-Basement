import { after } from "next/server";
import { requireProfile } from "../../../../../lib/api";
import { bad } from "../../../../../lib/http";
import { tellDownload } from "../../../../../lib/news";
import { countDownload, getListing } from "../../../../../lib/queries";

/** The full beat. getListing leaves fileUrl out unless this person is allowed to have it. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const listing = await getListing(id, ctx.profile.id);
  if (!listing) return bad("That's gone.", 404);
  if (!listing.fileUrl) return bad("The seller hasn't unlocked this yet.", 403);
  const mine = listing.userId === ctx.profile.id;
  if (listing.kind === "song" && !listing.canDownload && !mine) return bad("This one only plays here.", 403);
  if (listing.kind !== "feature" && listing.priceCents === null && !mine) {
    after(async () => {
      if (await countDownload(id, ctx.profile.id)) await tellDownload(listing, ctx.profile);
    });
  }
  let location = listing.fileUrl;
  if (!location.startsWith("/")) {
    const url = new URL(location);
    url.searchParams.set("download", "1");
    location = url.toString();
  }
  return new Response(null, { status: 302, headers: { location, "cache-control": "private, no-store" } });
}
