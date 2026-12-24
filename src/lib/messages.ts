import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { rateLimitStore } from "./rate-limit";
import type { Conversation, DirectMessage, Profile } from "./types";

type Person = Pick<Profile, "id" | "username" | "displayName" | "avatarHue" | "avatarUrl">;

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/** One row per pair, whoever wrote first. */
function pair(one: string, two: string): [string, string] {
  return one < two ? [one, two] : [two, one];
}

export async function listConversations(userId: string): Promise<Conversation[]> {
  const rows = await sql<{
    id: string;
    username: string;
    display_name: string;
    avatar_hue: number;
    avatar_url: string | null;
    person_id: string;
    body: string;
    user_id: string;
    created_at: Date | string;
    unread: boolean;
  }>(
    `select t.id, pr.id as person_id, pr.username, pr.display_name, pr.avatar_hue, pr.avatar_url,
      m.body, m.user_id, m.created_at,
      m.user_id <> $1 and m.created_at > coalesce(case when t.a_id = $1 then t.a_seen_at else t.b_seen_at end, '-infinity') as unread
     from dm_threads t
     join profiles pr on pr.id = case when t.a_id = $1 then t.b_id else t.a_id end
     join lateral (select body, user_id, created_at from dm_messages where thread_id = t.id order by created_at desc limit 1) m on true
     where (t.a_id = $1 or t.b_id = $1)
       and not exists (select 1 from blocks b where b.blocker_id = $1 and b.blocked_id = pr.id)
     order by m.created_at desc
     limit 100`,
    [userId],
  );
  return rows.map((row) => ({
    id: row.id,
    person: {
      id: row.person_id,
      username: row.username,
      displayName: row.display_name,
      avatarHue: Number(row.avatar_hue) || 140,
      avatarUrl: row.avatar_url ?? "",
    },
    last: row.body,
    mine: row.user_id === userId,
    createdAt: iso(row.created_at),
    unread: Boolean(row.unread),
  }));
}

export async function listDirectMessages(userId: string, otherId: string): Promise<DirectMessage[]> {
  const rows = await sql<{ id: string; user_id: string; body: string; created_at: Date | string }>(
    `select m.id, m.user_id, m.body, m.created_at
     from dm_messages m join dm_threads t on t.id = m.thread_id
     where t.a_id = $1 and t.b_id = $2
     order by m.created_at desc
     limit 200`,
    pair(userId, otherId),
  );
  return rows
    .reverse()
    .map((row) => ({ id: row.id, mine: row.user_id === userId, body: row.body, createdAt: iso(row.created_at) }));
}

export async function sendDirectMessage(from: Profile, to: Person, body: string): Promise<void> {
  if (from.id === to.id) throw new Error("That's you.");
  const blocked = await sql<{ blocker_id: string }>(
    `select blocker_id from blocks
     where (blocker_id = $1 and blocked_id = $2) or (blocker_id = $2 and blocked_id = $1)`,
    [from.id, to.id],
  );
  if (blocked.some((row) => row.blocker_id === from.id)) throw new Error("Unblock them first.");
  if (blocked.length > 0) throw new Error("You can't message this person.");
  const [a, b] = pair(from.id, to.id);
  let thread = await sql<{ id: string }>(`select id from dm_threads where a_id = $1 and b_id = $2`, [a, b]);
  if (!thread[0]) {
    if (!(await rateLimitStore(`dm-new:${from.id}`, 20, 24 * 60 * 60 * 1000))) {
      throw new Error("That's a lot of new chats for one day. Try again tomorrow.");
    }
    thread = await sql<{ id: string }>(
      `insert into dm_threads (id, a_id, b_id) values ($1,$2,$3)
       on conflict (a_id, b_id) do update set a_id = excluded.a_id
       returning id`,
      [randomUUID(), a, b],
    );
  }
  await sql(`insert into dm_messages (id, thread_id, user_id, body) values ($1,$2,$3,$4)`, [
    randomUUID(),
    thread[0].id,
    from.id,
    body,
  ]);
}

export async function markDirectSeen(userId: string, otherId: string): Promise<void> {
  await sql(
    `update dm_threads set
       a_seen_at = case when a_id = $3 then now() else a_seen_at end,
       b_seen_at = case when b_id = $3 then now() else b_seen_at end
     where a_id = $1 and b_id = $2`,
    [...pair(userId, otherId), userId],
  );
}

export async function markActivitySeen(userId: string): Promise<void> {
  await sql(`update profiles set activity_seen_at = now() where id = $1`, [userId]);
}

export async function markRequestsSeen(userId: string): Promise<void> {
  await sql(`update inquiries set buyer_seen_at = now() where buyer_id = $1`, [userId]);
  await sql(
    `update inquiries i set seller_seen_at = now() from listings l where l.id = i.listing_id and l.user_id = $1`,
    [userId],
  );
}

export async function unreadCounts(userId: string): Promise<{ activity: number; requests: number; messages: number }> {
  const rows = await sql<{ activity: string | number; requests: string | number; messages: string | number }>(
    `select
      (select count(*) from inquiries i join listings l on l.id = i.listing_id
       where (l.user_id = $1 and (
           i.created_at > coalesce(i.seller_seen_at, '-infinity')
           or exists (select 1 from inquiry_messages m where m.inquiry_id = i.id and m.user_id <> $1
             and m.created_at > coalesce(i.seller_seen_at, '-infinity'))))
         or (i.buyer_id = $1 and (
           i.status_at > coalesce(i.buyer_seen_at, i.created_at)
           or exists (select 1 from inquiry_messages m where m.inquiry_id = i.id and m.user_id <> $1
             and m.created_at > coalesce(i.buyer_seen_at, i.created_at))))) as requests,
      (select count(*) from dm_threads t
       where (t.a_id = $1 or t.b_id = $1)
         and not exists (select 1 from blocks b where b.blocker_id = $1 and b.blocked_id in (t.a_id, t.b_id))
         and exists (select 1 from dm_messages m where m.thread_id = t.id and m.user_id <> $1
           and m.created_at > coalesce(case when t.a_id = $1 then t.a_seen_at else t.b_seen_at end, '-infinity'))) as messages,
      (select (select count(*) from follows f where f.following_id = $1 and f.created_at > me.activity_seen_at)
         + (select count(*) from post_likes l join posts p on p.id = l.post_id
            where p.user_id = $1 and l.user_id <> $1 and l.created_at > me.activity_seen_at)
         + (select count(*) from post_comments c join posts p on p.id = c.post_id
            where p.user_id = $1 and c.user_id <> $1 and c.created_at > me.activity_seen_at)
         + (select count(*) from listing_comments c join listings l on l.id = c.listing_id
            where l.user_id = $1 and c.user_id <> $1 and c.created_at > me.activity_seen_at)
         + (select count(*) from posts p join listings l on l.id = p.listing_id
            where l.user_id = $1 and p.user_id <> $1 and p.created_at > me.activity_seen_at)
         + (select count(*) from feedback_reviews r join feedback_tracks t on t.id = r.track_id
            where t.user_id = $1 and r.created_at > me.activity_seen_at)
         + (select count(*) from collab_requests c where c.to_id = $1 and c.created_at > me.activity_seen_at)
         + (select count(*) from show_rsvps r join shows s on s.id = r.show_id
            where s.user_id = $1 and r.user_id <> $1 and r.created_at > me.activity_seen_at)
       from profiles me where me.id = $1) as activity`,
    [userId],
  );
  return {
    activity: Number(rows[0]?.activity ?? 0),
    requests: Number(rows[0]?.requests ?? 0),
    messages: Number(rows[0]?.messages ?? 0),
  };
}

export async function isBlocked(blockerId: string, blockedId: string): Promise<boolean> {
  const rows = await sql(`select 1 from blocks where blocker_id = $1 and blocked_id = $2`, [blockerId, blockedId]);
  return rows.length > 0;
}

export async function setBlocked(blockerId: string, blockedId: string, on: boolean): Promise<void> {
  if (blockerId === blockedId) throw new Error("That's you.");
  if (on) {
    await sql(`insert into blocks (blocker_id, blocked_id) values ($1,$2) on conflict do nothing`, [blockerId, blockedId]);
  } else {
    await sql(`delete from blocks where blocker_id = $1 and blocked_id = $2`, [blockerId, blockedId]);
  }
}
