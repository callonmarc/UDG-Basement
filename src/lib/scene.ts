import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { apart, refuseBlocked } from "./blocks";
import { cityKey, geocodePlace, milesBetween } from "./geo";
import type { ActivityItem, Listing, Profile, Show, TimedComment } from "./types";

type ProfileBits = {
  id: string;
  username: string;
  display_name: string;
  role: string;
  avatar_hue: number;
  avatar_url: string | null;
  banner_url?: string | null;
};

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function miniProfile(row: ProfileBits): Profile {
  return {
    id: row.id,
    identitySub: "",
    stage: "",
    username: row.username,
    displayName: row.display_name,
    role: "Artist",
    bio: "",
    location: "",
    genres: [],
    avatarHue: Number(row.avatar_hue) || 140,
    avatarUrl: row.avatar_url ?? "",
    bannerUrl: row.banner_url ?? "",
    lat: null,
    lng: null,
    onboarded: true,
    payoutMethod: "dm",
    payoutHandle: "",
    instagram: "",
    tiktok: "",
    youtube: "",
    soundcloud: "",
    xUrl: "",
    createdAt: new Date(0).toISOString(),
  };
}

export async function attachListingComments(items: Listing[], viewerId: string | null): Promise<Listing[]> {
  if (items.length === 0) return items;
  const rows = await sql<
    ProfileBits & { comment_id: string; listing_id: string; user_id: string; body: string; at_second: number; created_at: Date | string }
  >(
    `select c.id as comment_id, c.listing_id, c.user_id, c.body, c.at_second, c.created_at,
      pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url
     from listing_comments c
     join profiles pr on pr.id = c.user_id
     where c.listing_id = any($1::text[]) and ${apart("c.user_id", "$2::text")}
     order by c.at_second asc, c.created_at asc`,
    [items.map((item) => item.id), viewerId],
  );
  const byId = new Map<string, TimedComment[]>();
  for (const row of rows) {
    const list = byId.get(row.listing_id) ?? [];
    list.push({
      id: row.comment_id,
      userId: row.user_id,
      body: row.body,
      atSecond: Number(row.at_second) || 0,
      createdAt: iso(row.created_at),
      author: miniProfile(row),
    });
    byId.set(row.listing_id, list);
  }
  return items.map((item) => ({ ...item, comments: byId.get(item.id) ?? [] }));
}

export async function attachTrackComments<T extends { id: string; comments: TimedComment[] }>(tracks: T[], viewerId: string | null): Promise<T[]> {
  if (tracks.length === 0) return tracks;
  const rows = await sql<
    ProfileBits & { comment_id: string; track_id: string; user_id: string; body: string; at_second: number; created_at: Date | string }
  >(
    `select c.id as comment_id, c.track_id, c.user_id, c.body, c.at_second, c.created_at,
      pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url
     from track_comments c
     join profiles pr on pr.id = c.user_id
     where c.track_id = any($1::text[]) and ${apart("c.user_id", "$2::text")}
     order by c.at_second asc, c.created_at asc`,
    [tracks.map((track) => track.id), viewerId],
  );
  const byId = new Map<string, TimedComment[]>();
  for (const row of rows) {
    const list = byId.get(row.track_id) ?? [];
    list.push({
      id: row.comment_id,
      userId: row.user_id,
      body: row.body,
      atSecond: Number(row.at_second) || 0,
      createdAt: iso(row.created_at),
      author: miniProfile(row),
    });
    byId.set(row.track_id, list);
  }
  return tracks.map((track) => ({ ...track, comments: byId.get(track.id) ?? [] }));
}

export async function addListingComment(listingId: string, userId: string, body: string, atSecond: number): Promise<void> {
  const listing = await sql<{ user_id: string }>(`select user_id from listings where id = $1`, [listingId]);
  if (!listing[0]) throw new Error("That beat is gone.");
  await refuseBlocked(listing[0].user_id, userId, "That beat is gone.");
  const text = body.trim().slice(0, 280);
  if (!text) throw new Error("Write the note.");
  await sql(
    `insert into listing_comments (id, listing_id, user_id, body, at_second) values ($1,$2,$3,$4,$5)`,
    [randomUUID(), listingId, userId, text, Math.max(0, Math.floor(atSecond))],
  );
}

export async function addTrackComment(trackId: string, userId: string, body: string, atSecond: number): Promise<void> {
  const track = await sql<{ user_id: string }>(`select user_id from feedback_tracks where id = $1`, [trackId]);
  if (!track[0]) throw new Error("That track is gone.");
  await refuseBlocked(track[0].user_id, userId, "That track is gone.");
  const text = body.trim().slice(0, 280);
  if (!text) throw new Error("Write the note.");
  await sql(
    `insert into track_comments (id, track_id, user_id, body, at_second) values ($1,$2,$3,$4,$5)`,
    [randomUUID(), trackId, userId, text, Math.max(0, Math.floor(atSecond))],
  );
}

export async function sendCollab(fromId: string, toUsername: string, stage: string, kind: "collab" | "beat", note: string): Promise<void> {
  const target = await sql<{ id: string }>(
    `select id from profiles where lower(username) = lower($1) and (stage = $2 or stage = 'seed') limit 1`,
    [toUsername, stage],
  );
  if (!target[0]) throw new Error("That profile is gone.");
  if (target[0].id === fromId) throw new Error("That's you.");
  await refuseBlocked(target[0].id, fromId);
  await sql(
    `insert into collab_requests (id, from_id, to_id, kind, note) values ($1,$2,$3,$4,$5)
     on conflict (from_id, to_id, kind) do update set note = excluded.note, created_at = now()`,
    [randomUUID(), fromId, target[0].id, kind, note.trim().slice(0, 280)],
  );
}

export async function createShow(input: {
  userId: string;
  stage: string;
  title: string;
  flyerUrl: string;
  city: string;
  venue: string;
  startsAt: string;
  lat: number | null;
  lng: number | null;
}): Promise<void> {
  const title = input.title.trim().slice(0, 80);
  const city = input.city.trim().slice(0, 80);
  if (!title) throw new Error("Name the show.");
  if (!city) throw new Error("Add the city.");
  const starts = new Date(input.startsAt);
  if (Number.isNaN(starts.getTime())) throw new Error("Add the date.");
  await sql(
    `insert into shows (id, user_id, stage, title, flyer_url, city, venue, starts_at, lat, lng)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      randomUUID(),
      input.userId,
      input.stage,
      title,
      input.flyerUrl.slice(0, 800),
      city,
      input.venue.trim().slice(0, 80),
      starts.toISOString(),
      input.lat,
      input.lng,
    ],
  );
}

export async function listShows(
  stage: string,
  viewer: Profile | null,
  radiusMiles: number | null,
): Promise<Show[]> {
  const rows = await sql<
    ProfileBits & {
      show_id: string;
      user_id: string;
      title: string;
      flyer_url: string;
      city: string;
      venue: string;
      starts_at: Date | string;
      lat: number | string | null;
      lng: number | string | null;
      show_created: Date | string;
      rsvp_count: string | number;
      going: boolean;
    }
  >(
    `select s.id as show_id, s.user_id, s.title, s.flyer_url, s.city, s.venue, s.starts_at, s.lat, s.lng, s.created_at as show_created,
      pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url,
      (select count(*) from show_rsvps r where r.show_id = s.id) as rsvp_count,
      exists(select 1 from show_rsvps r where r.show_id = s.id and r.user_id = $2) as going
     from shows s
     join profiles pr on pr.id = s.user_id
     where (s.stage = $1 or s.stage = 'seed') and ${apart("s.user_id", "$2::text")}
     order by s.starts_at asc
     limit 80`,
    [stage, viewer?.id ?? null],
  );
  const shows = rows.map((row) => {
    const lat = row.lat === null || row.lat === undefined ? null : Number(row.lat);
    const lng = row.lng === null || row.lng === undefined ? null : Number(row.lng);
    let miles: number | null = null;
    if (viewer?.lat != null && viewer.lng != null && lat != null && lng != null) {
      miles = milesBetween(viewer.lat, viewer.lng, lat, lng);
    }
    return {
      id: row.show_id,
      userId: row.user_id,
      title: row.title,
      flyerUrl: row.flyer_url,
      city: row.city,
      venue: row.venue,
      startsAt: iso(row.starts_at),
      lat,
      lng,
      createdAt: iso(row.show_created),
      author: miniProfile(row),
      rsvpCount: Number(row.rsvp_count) || 0,
      going: Boolean(row.going),
      miles,
    };
  });
  if (!viewer) return shows;
  let originLat = viewer.lat;
  let originLng = viewer.lng;
  if ((originLat == null || originLng == null) && viewer.location) {
    const point = await geocodePlace(viewer.location);
    originLat = point?.lat ?? null;
    originLng = point?.lng ?? null;
  }
  const located = await Promise.all(
    shows.map(async (show) => {
      const point = show.lat != null && show.lng != null ? { lat: show.lat, lng: show.lng } : show.city ? await geocodePlace(show.city) : null;
      const lat = point?.lat ?? show.lat;
      const lng = point?.lng ?? show.lng;
      const miles =
        originLat != null && originLng != null && lat != null && lng != null ? milesBetween(originLat, originLng, lat, lng) : show.miles;
      return { ...show, lat, lng, miles };
    }),
  );
  if (radiusMiles == null) return located;
  if (originLat == null && !viewer.location) return located;
  return located.filter((show) => {
    if (show.miles != null) return show.miles <= radiusMiles;
    if (!viewer.location) return true;
    return cityKey(show.city) === cityKey(viewer.location) || cityKey(viewer.location).includes(cityKey(show.city));
  });
}

export async function toggleShowRsvp(showId: string, userId: string): Promise<boolean> {
  const show = await sql<{ user_id: string }>(`select user_id from shows where id = $1`, [showId]);
  if (!show[0]) throw new Error("That show is gone.");
  const existing = await sql<{ show_id: string }>(`select show_id from show_rsvps where show_id = $1 and user_id = $2`, [
    showId,
    userId,
  ]);
  if (existing[0]) {
    await sql(`delete from show_rsvps where show_id = $1 and user_id = $2`, [showId, userId]);
    return false;
  }
  await refuseBlocked(show[0].user_id, userId, "That show is gone.");
  await sql(`insert into show_rsvps (show_id, user_id) values ($1,$2)`, [showId, userId]);
  return true;
}

export async function listActivity(userId: string): Promise<ActivityItem[]> {
  const rows = await sql<
    ProfileBits & { item_id: string; kind: ActivityItem["kind"]; text: string; href: string; created_at: Date | string }
  >(
    `select * from (
      select f.follower_id || '-follow' as item_id, 'follow'::text as kind, 'followed you' as text,
        '/profile/' || pr.username as href, f.created_at,
        pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url
      from follows f join profiles pr on pr.id = f.follower_id
      where f.following_id = $1
      union all
      select l.post_id || l.user_id || '-like', 'like', 'liked your ' || case when p.kind = 'triller' then 'clip' else 'post' end, case when p.kind = 'triller' then '/clips?at=' || p.id else '/' end, l.created_at,
        pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url
      from post_likes l
      join posts p on p.id = l.post_id
      join profiles pr on pr.id = l.user_id
      where p.user_id = $1 and l.user_id <> $1
      union all
      select c.id, 'comment', 'commented on your ' || case when p.kind = 'triller' then 'clip' else 'post' end, case when p.kind = 'triller' then '/clips?at=' || p.id else '/' end, c.created_at,
        pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url
      from post_comments c
      join posts p on p.id = c.post_id
      join profiles pr on pr.id = c.user_id
      where p.user_id = $1 and c.user_id <> $1
      union all
      select c.id, 'comment', 'left a note on your ' || case when l.kind = 'song' then 'song' else 'beat' end || ' at ' || c.at_second || 's', case when l.kind = 'song' then '/songs/' else '/beats?at=' end || l.id, c.created_at,
        pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url
      from listing_comments c
      join listings l on l.id = c.listing_id
      join profiles pr on pr.id = c.user_id
      where l.user_id = $1 and c.user_id <> $1
      union all
      select p.id || '-hop', 'hop', 'made a clip on ' || l.title, '/clips?beat=' || l.id || '&at=' || p.id, p.created_at,
        pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url
      from posts p
      join listings l on l.id = p.listing_id
      join profiles pr on pr.id = p.user_id
      where l.user_id = $1 and p.user_id <> $1
      union all
      select r.id, 'comment', case when r.pick is null then 'reacted to ' else 'voted on ' end || t.title, '/feedback?tab=yours', r.created_at,
        pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url
      from feedback_reviews r
      join feedback_tracks t on t.id = r.track_id
      join profiles pr on pr.id = r.reviewer_id
      where t.user_id = $1
      union all
      select c.id, 'comment', 'left a note on ' || t.title || ' at ' || c.at_second || 's', '/feedback?tab=yours', c.created_at,
        pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url
      from track_comments c
      join feedback_tracks t on t.id = c.track_id
      join profiles pr on pr.id = c.user_id
      where t.user_id = $1 and c.user_id <> $1
      union all
      select c.id, 'collab', case when c.kind = 'beat' then 'asked for a beat' else 'wants to collab' end, '/profile/' || pr.username, c.created_at,
        pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url
      from collab_requests c
      join profiles pr on pr.id = c.from_id
      where c.to_id = $1
      union all
      select i.id, 'request', 'requested ' || l.title, '/inbox', i.created_at,
        pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url
      from inquiries i
      join listings l on l.id = i.listing_id
      join profiles pr on pr.id = i.buyer_id
      where l.user_id = $1
      union all
      select m.id, 'request', 'messaged you about ' || l.title, '/inbox', m.created_at,
        pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url
      from inquiry_messages m
      join inquiries i on i.id = m.inquiry_id
      join listings l on l.id = i.listing_id
      join profiles pr on pr.id = m.user_id
      where m.user_id <> $1 and (i.buyer_id = $1 or l.user_id = $1)
      union all
      select i.id || i.status, 'request', 'marked ' || l.title || ' ' || i.status, '/inbox', i.status_at,
        pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url
      from inquiries i
      join listings l on l.id = i.listing_id
      join profiles pr on pr.id = l.user_id
      where i.buyer_id = $1 and i.status <> 'new' and i.status_at is not null
      union all
      select r.show_id || r.user_id, 'rsvp', 'is going to ' || s.title, '/shows', r.created_at,
        pr.id, pr.username, pr.display_name, pr.role, pr.avatar_hue, pr.avatar_url, pr.banner_url
      from show_rsvps r
      join shows s on s.id = r.show_id
      join profiles pr on pr.id = r.user_id
      where s.user_id = $1 and r.user_id <> $1
    ) activity
    where ${apart("activity.id", "$1")}
    order by created_at desc
    limit 80`,
    [userId],
  );
  return rows.map((row) => ({
    id: row.item_id,
    kind: row.kind,
    text: row.text,
    href: row.href,
    createdAt: iso(row.created_at),
    actor: miniProfile(row),
  }));
}
