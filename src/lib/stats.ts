import { sql } from "./db";
import type { ListingKind } from "./types";

export type BeatStats = {
  id: string;
  title: string;
  kind: ListingKind;
  free: boolean;
  /** A song that only plays here. */
  playOnly: boolean;
  plays: number;
  /** In the last seven days. */
  week: number;
  downloads: number;
  sold: number;
  clips: number;
};

export type Holder = {
  username: string;
  displayName: string;
  avatarUrl: string;
  avatarHue: number;
  role: string;
  location: string;
  bought: boolean;
  at: string;
};

/** Your own plays don't count. */
export async function addPlay(listingId: string, listenerSub: string | null): Promise<void> {
  await sql(
    `insert into beat_plays (listing_id, day, plays)
     select l.id, current_date, 1 from listings l join profiles p on p.id = l.user_id
     where l.id = $1 and l.kind in ('beat', 'song') and p.identity_sub is distinct from $2
     on conflict (listing_id, day) do update set plays = beat_plays.plays + 1`,
    [listingId, listenerSub],
  );
}

/** Everything one person has up, or just one of them. */
export async function beatStats(userId: string, only: string | null = null): Promise<BeatStats[]> {
  const rows = await sql<{ id: string; title: string; kind: ListingKind; license_type: string | null; price_cents: number | null; plays: string; week: string; downloads: string; sold: string; clips: string }>(
    `select l.id, l.title, l.kind, l.license_type, l.price_cents,
       (select coalesce(sum(b.plays), 0) from beat_plays b where b.listing_id = l.id) as plays,
       (select coalesce(sum(b.plays), 0) from beat_plays b where b.listing_id = l.id and b.day > current_date - 7) as week,
       (select count(*) from beat_downloads d where d.listing_id = l.id) as downloads,
       (select count(*) from inquiries i where i.listing_id = l.id and l.price_cents > 0 and i.status in ('paid', 'delivered')) as sold,
       (select count(*) from posts p where p.listing_id = l.id) as clips
     from listings l
     where l.user_id = $1 and l.kind in ('beat', 'song') and ($2::text is null or l.id = $2)
     order by l.created_at desc`,
    [userId, only],
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    kind: row.kind,
    free: row.price_cents === null,
    playOnly: row.kind === "song" && row.license_type !== "free",
    plays: Number(row.plays),
    week: Number(row.week),
    downloads: Number(row.downloads),
    sold: Number(row.sold),
    clips: Number(row.clips),
  }));
}

/** Who has the full beat: downloaded it free, or paid for it. Leaves out anybody blocked, either way around. */
export async function whoHas(listingId: string, ownerId: string): Promise<Holder[]> {
  const rows = await sql<{ username: string; display_name: string; avatar_url: string | null; avatar_hue: number; role: string; location: string; bought: boolean; at: Date | string }>(
    `select p.username, p.display_name, p.avatar_url, p.avatar_hue, p.role, p.location, bool_or(g.bought) as bought, max(g.at) as at
     from (
       select d.listing_id, d.user_id, false as bought, d.created_at as at from beat_downloads d where d.listing_id = $1
       union all
       select i.listing_id, i.buyer_id, true, coalesce(i.status_at, i.created_at) from inquiries i
       join listings paid on paid.id = i.listing_id and paid.price_cents > 0
       where i.listing_id = $1 and i.status in ('paid', 'delivered')
     ) g
     join listings l on l.id = g.listing_id and l.user_id = $2
     join profiles p on p.id = g.user_id
     where not exists (select 1 from blocks b where (b.blocker_id = $2 and b.blocked_id = p.id) or (b.blocker_id = p.id and b.blocked_id = $2))
     group by p.id
     order by max(g.at) desc
     limit 300`,
    [listingId, ownerId],
  );
  return rows.map((row) => ({
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_url ?? "",
    avatarHue: Number(row.avatar_hue),
    role: row.role,
    location: row.location,
    bought: row.bought,
    at: new Date(row.at).toISOString(),
  }));
}

export const countOf = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
