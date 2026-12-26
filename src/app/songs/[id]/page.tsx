import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ClipTile } from "@/components/ClipTile";
import { SongPage } from "@/components/Songs";
import { isClip } from "@/lib/format";
import { getListing, listPosts } from "@/lib/queries";
import { attachListingComments } from "@/lib/scene";
import { pageViewer } from "@/lib/session";
import { listingPreview } from "@/lib/share";

type Ask = { params: Promise<{ id: string }> };

const find = cache(async (id: string, me: string | null) => {
  const item = await getListing(id, me);
  return item?.kind === "song" ? item : null;
});

export async function generateMetadata({ params }: Ask): Promise<Metadata> {
  const item = await find((await params).id, null);
  return item ? listingPreview(item) : {};
}

export default async function OneSongPage({ params }: Ask) {
  const { id } = await params;
  const viewer = await pageViewer();
  const me = viewer.profile?.id ?? null;
  const found = await find(id, me);
  if (!found) notFound();
  const [[item], posts] = await Promise.all([
    attachListingComments([found], me),
    listPosts(viewer.profile?.stage ?? "production", me, undefined, "triller", false, id),
  ]);
  const videos = posts.filter(isClip);
  return (
    <SongPage key={item.id} item={item} me={viewer.profile}>
      {videos.length ? (
        <section className="mt-6" aria-label="Videos">
          <h2 className="mb-2 text-lg font-bold">{videos.length === 1 ? "the video" : "the videos"}</h2>
          <div className="clip-grid">
            {videos.map((post) => (
              <ClipTile key={post.id} post={post} href={`/clips?beat=${item.id}&at=${post.id}`} />
            ))}
          </div>
        </section>
      ) : null}
    </SongPage>
  );
}
