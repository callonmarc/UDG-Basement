import { randomUUID } from "node:crypto";
import { apart, blockBetween } from "./blocks";
import { sql } from "./db";
import { rateLimitStore } from "./rate-limit";
import { listingPath, messageWords } from "./format";
import type { ChatPerson, ChatView, Conversation, DirectMessage, ListingKind, MessageKind, Profile, SharedItem } from "./types";

type Person = Pick<Profile, "id" | "username" | "displayName" | "avatarHue" | "avatarUrl">;

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/** One row per pair, whoever wrote first. */
function pair(one: string, two: string): [string, string] {
  return one < two ? [one, two] : [two, one];
}

type PersonRow = {
  person_id: string;
  username: string;
  display_name: string;
  avatar_hue: number;
  avatar_url: string | null;
};

const PERSON = `pr.id as person_id, pr.username, pr.display_name, pr.avatar_hue, pr.avatar_url`;

function mapPerson(row: PersonRow): ChatPerson {
  return {
    id: row.person_id,
    username: row.username,
    displayName: row.display_name,
    avatarHue: Number(row.avatar_hue) || 140,
    avatarUrl: row.avatar_url ?? "",
  };
}

export async function listConversations(userId: string): Promise<Conversation[]> {
  const rows = await sql<
    PersonRow & {
      id: string;
      kind: MessageKind;
      body: string;
      user_id: string;
      created_at: Date | string;
      unread: number | string;
      muted: boolean;
    }
  >(
    `select t.id, ${PERSON}, m.kind, m.body, m.user_id, m.created_at,
      case when t.a_id = $1 then t.a_muted else t.b_muted end as muted,
      (select count(*) from dm_messages u where u.thread_id = t.id and u.user_id <> $1
        and u.created_at > coalesce(case when t.a_id = $1 then t.a_seen_at else t.b_seen_at end, '-infinity')) as unread
     from dm_threads t
     join profiles pr on pr.id = case when t.a_id = $1 then t.b_id else t.a_id end
     join lateral (select kind, body, user_id, created_at from dm_messages where thread_id = t.id order by created_at desc limit 1) m on true
     where (t.a_id = $1 or t.b_id = $1)
       and not exists (select 1 from blocks b where b.blocker_id = $1 and b.blocked_id = pr.id)
     order by m.created_at desc
     limit 100`,
    [userId],
  );
  return rows.map((row) => ({
    id: row.id,
    person: mapPerson(row),
    last: messageWords(row),
    mine: row.user_id === userId,
    createdAt: iso(row.created_at),
    unread: Number(row.unread) || 0,
    muted: Boolean(row.muted),
  }));
}

/** People you follow and haven't written with yet. */
export async function listNewPeople(userId: string): Promise<ChatPerson[]> {
  const rows = await sql<PersonRow>(
    `select ${PERSON} from follows f join profiles pr on pr.id = f.following_id
     where f.follower_id = $1 and pr.id <> $1
       and not exists (select 1 from dm_threads t join dm_messages m on m.thread_id = t.id
         where (t.a_id = $1 and t.b_id = pr.id) or (t.b_id = $1 and t.a_id = pr.id))
       and not exists (select 1 from blocks b
         where (b.blocker_id = $1 and b.blocked_id = pr.id) or (b.blocker_id = pr.id and b.blocked_id = $1))
     order by f.created_at desc
     limit 20`,
    [userId],
  );
  return rows.map(mapPerson);
}

type MessageRow = {
  id: string;
  user_id: string;
  kind: MessageKind;
  body: string;
  created_at: Date | string;
  media_url: string | null;
  seconds: number | null;
  peaks: string | null;
  reply_user: string | null;
  reply_kind: MessageKind | null;
  reply_body: string | null;
  reactions: { emoji: string; user_id: string }[] | null;
  listing_id: string | null;
  listing_title: string;
  listing_kind: ListingKind;
  listing_price: number | null;
  listing_preview: string | null;
  listing_file: string | null;
  listing_start: number | null;
  listing_length: number | null;
  listing_by: string;
  post_id: string | null;
  post_body: string;
  post_url: string | null;
  post_start: number | null;
  post_by: string;
  post_username: string;
};

function sharedItem(row: MessageRow): SharedItem | null {
  if (row.listing_id) {
    const price = row.listing_price === null ? null : Number(row.listing_price);
    // A beat that costs money only ever travels as its preview.
    const full = price ? null : row.listing_file;
    return {
      kind: row.listing_kind,
      title: row.listing_title,
      by: row.listing_by,
      href: row.listing_kind === "song" ? listingPath("song", row.listing_id) : `/${row.listing_kind === "beat" ? "beats" : "features"}#listing-${row.listing_id}`,
      url: row.listing_preview ?? full,
      start: row.listing_preview ? 0 : Number(row.listing_start) || 0,
      length: Number(row.listing_length) || 20,
      price,
    };
  }
  if (row.post_id) {
    return {
      kind: "clip",
      title: row.post_body === "clip" ? "" : row.post_body,
      by: row.post_by,
      href: `/clips?by=${row.post_username}&at=${row.post_id}`,
      url: row.post_url,
      start: Number(row.post_start) || 0,
      length: 0,
      price: null,
    };
  }
  return null;
}

const PAGE = 60;

/** The newest messages, or the ones before `before`. */
export async function readChat(userId: string, otherId: string, before = ""): Promise<ChatView> {
  const [a, b] = pair(userId, otherId);
  const [rows, state] = await Promise.all([
    sql<MessageRow>(
      `select m.id, m.user_id, m.kind, m.body, m.created_at, m.media_url, m.seconds, m.peaks,
        r.user_id as reply_user, r.kind as reply_kind, left(r.body, 140) as reply_body,
        (select json_agg(json_build_object('emoji', x.emoji, 'user_id', x.user_id) order by x.created_at)
          from dm_reactions x where x.message_id = m.id) as reactions,
        l.id as listing_id, l.title as listing_title, l.kind as listing_kind, l.price_cents as listing_price,
        l.preview_url as listing_preview, l.file_url as listing_file, l.preview_start as listing_start,
        l.clip_seconds as listing_length, lp.display_name as listing_by,
        p.id as post_id, p.body as post_body, p.clip_url as post_url, p.start_second as post_start,
        pp.display_name as post_by, pp.username as post_username
       from dm_messages m join dm_threads t on t.id = m.thread_id
       left join dm_messages r on r.id = m.reply_to
       left join listings l on l.id = m.listing_id and ${apart("l.user_id", "$4::text")} left join profiles lp on lp.id = l.user_id
       left join posts p on p.id = m.post_id and ${apart("p.user_id", "$4::text")} left join profiles pp on pp.id = p.user_id
       where t.a_id = $1 and t.b_id = $2
         and ($3 = '' or (m.created_at, m.id) < (select c.created_at, c.id from dm_messages c where c.id = $3))
       order by m.created_at desc, m.id desc
       limit ${PAGE + 1}`,
      [a, b, before, userId],
    ),
    sql<{ seen_id: string | null; typing: boolean | null }>(
      `select
        (select m.id from dm_messages m where m.thread_id = t.id and m.user_id = $3
           and m.created_at <= case when t.a_id = $3 then t.b_seen_at else t.a_seen_at end
         order by m.created_at desc, m.id desc limit 1) as seen_id,
        case when t.a_id = $3 then t.b_typing_at else t.a_typing_at end > now() - interval '6 seconds'
          and not exists (select 1 from blocks where (blocker_id = $1 and blocked_id = $2) or (blocker_id = $2 and blocked_id = $1)) as typing
       from dm_threads t where t.a_id = $1 and t.b_id = $2`,
      [a, b, userId],
    ),
  ]);
  const messages: DirectMessage[] = rows
    .slice(0, PAGE)
    .reverse()
    .map((row) => ({
      id: row.id,
      mine: row.user_id === userId,
      kind: row.kind,
      body: row.body,
      createdAt: iso(row.created_at),
      mediaUrl: row.media_url,
      seconds: Number(row.seconds) || 0,
      peaks: row.peaks ?? "",
      reply: row.reply_kind ? { mine: row.reply_user === userId, kind: row.reply_kind, body: row.reply_body ?? "" } : null,
      reactions: (row.reactions ?? []).map((item) => ({ emoji: item.emoji, mine: item.user_id === userId })),
      shared: sharedItem(row),
    }));
  return {
    messages,
    more: rows.length > PAGE,
    seenId: state[0]?.seen_id ?? "",
    typing: Boolean(state[0]?.typing),
  };
}

async function refuseChat(fromId: string, toId: string) {
  const blocker = await blockBetween(fromId, toId);
  if (blocker === "me") throw new Error("Unblock them first.");
  if (blocker) throw new Error("You can't message this person.");
}

export type NewMessage = {
  /** Made on the phone, so sending the same one again after a bad connection doesn't double it. */
  id: string;
  kind: MessageKind;
  body: string;
  mediaUrl: string | null;
  seconds: number;
  peaks: string;
  replyTo: string;
  listingId: string;
  postId: string;
};

/** True when it's new and they should hear about it. */
export async function sendDirectMessage(from: Profile, to: Person, message: NewMessage): Promise<boolean> {
  if (from.id === to.id) throw new Error("That's you.");
  await refuseChat(from.id, to.id);
  if (message.listingId) {
    const rows = await sql<{ kind: ListingKind }>(`select kind from listings where id = $1 and (stage = $2 or stage = 'seed')`, [message.listingId, from.stage]);
    if (!rows[0]) throw new Error("That's gone.");
    // So the chat list and the notification don't call a song a beat.
    if (rows[0].kind === "song") message.body = "song";
  }
  if (message.postId) {
    const rows = await sql(
      `select 1 from posts where id = $1 and (stage = $2 or stage = 'seed') and kind = 'triller' and clip_url is not null`,
      [message.postId, from.stage],
    );
    if (!rows[0]) throw new Error("That clip is gone.");
  }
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
  const threadId = thread[0].id;
  const made = await sql(
    `insert into dm_messages (id, thread_id, user_id, kind, body, media_url, seconds, peaks, reply_to, listing_id, post_id)
     values ($1,$2,$3,$4,$5,$6,$7,$8,(select id from dm_messages where id = $9 and thread_id = $2),$10,$11)
     on conflict (id) do nothing
     returning id`,
    [
      message.id,
      threadId,
      from.id,
      message.kind,
      message.body,
      message.mediaUrl,
      message.seconds || null,
      message.peaks || null,
      message.replyTo,
      message.listingId || null,
      message.postId || null,
    ],
  );
  const mute = await sql<{ muted: boolean }>(
    `update dm_threads set
       a_typing_at = case when a_id = $2 then null else a_typing_at end,
       b_typing_at = case when b_id = $2 then null else b_typing_at end
     where id = $1
     returning case when a_id = $2 then b_muted else a_muted end as muted`,
    [threadId, from.id],
  );
  return made.length > 0 && !mute[0]?.muted;
}

/** One reaction each. The same one again, or none, takes it off. */
export async function reactToMessage(user: Profile, other: Person, messageId: string, emoji: string): Promise<void> {
  await refuseChat(user.id, other.id);
  const [a, b] = pair(user.id, other.id);
  const found = await sql(
    `select 1 from dm_messages m join dm_threads t on t.id = m.thread_id where m.id = $1 and t.a_id = $2 and t.b_id = $3`,
    [messageId, a, b],
  );
  if (!found[0]) throw new Error("That message is gone.");
  if (!emoji) {
    await sql(`delete from dm_reactions where message_id = $1 and user_id = $2`, [messageId, user.id]);
    return;
  }
  await sql(
    `insert into dm_reactions (message_id, user_id, emoji) values ($1,$2,$3)
     on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now()`,
    [messageId, user.id, emoji],
  );
}

/** Takes back your own message, for both sides. */
export async function unsendMessage(userId: string, messageId: string): Promise<string[]> {
  const gone = await sql<{ media_url: string | null }>(`delete from dm_messages where id = $1 and user_id = $2 returning media_url`, [messageId, userId]);
  return gone.flatMap((row) => row.media_url ?? []);
}

export async function markTyping(userId: string, otherId: string): Promise<void> {
  await sql(
    `update dm_threads set
       a_typing_at = case when a_id = $3 then now() else a_typing_at end,
       b_typing_at = case when b_id = $3 then now() else b_typing_at end
     where a_id = $1 and b_id = $2`,
    [...pair(userId, otherId), userId],
  );
}

export async function setMuted(userId: string, otherId: string, on: boolean): Promise<void> {
  const rows = await sql(
    `update dm_threads set
       a_muted = case when a_id = $3 then $4 else a_muted end,
       b_muted = case when b_id = $3 then $4 else b_muted end
     where a_id = $1 and b_id = $2
     returning id`,
    [...pair(userId, otherId), userId, on],
  );
  if (!rows[0]) throw new Error("Say something first.");
}

export async function isMuted(userId: string, otherId: string): Promise<boolean> {
  const rows = await sql<{ muted: boolean }>(
    `select case when a_id = $3 then a_muted else b_muted end as muted from dm_threads where a_id = $1 and b_id = $2`,
    [...pair(userId, otherId), userId],
  );
  return Boolean(rows[0]?.muted);
}

/** Someone who's blocked, either way, doesn't get to see that it was read. */
export async function markDirectSeen(userId: string, otherId: string): Promise<void> {
  await sql(
    `update dm_threads set
       a_seen_at = case when a_id = $3 then now() else a_seen_at end,
       b_seen_at = case when b_id = $3 then now() else b_seen_at end
     where a_id = $1 and b_id = $2
       and not exists (select 1 from blocks where (blocker_id = $1 and blocked_id = $2) or (blocker_id = $2 and blocked_id = $1))`,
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
       where (i.status in ('paid', 'delivered') or not exists (select 1 from blocks b where b.blocker_id = $1 and b.blocked_id in (i.buyer_id, l.user_id)))
         and ((l.user_id = $1 and (
           i.created_at > coalesce(i.seller_seen_at, '-infinity')
           or exists (select 1 from inquiry_messages m where m.inquiry_id = i.id and m.user_id <> $1
             and m.created_at > coalesce(i.seller_seen_at, '-infinity'))))
         or (i.buyer_id = $1 and (
           i.status_at > coalesce(i.buyer_seen_at, i.created_at)
           or exists (select 1 from inquiry_messages m where m.inquiry_id = i.id and m.user_id <> $1
             and m.created_at > coalesce(i.buyer_seen_at, i.created_at)))))) as requests,
      (select count(*) from dm_threads t
       where (t.a_id = $1 or t.b_id = $1)
         and not exists (select 1 from blocks b where b.blocker_id = $1 and b.blocked_id in (t.a_id, t.b_id))
         and exists (select 1 from dm_messages m where m.thread_id = t.id and m.user_id <> $1
           and m.created_at > coalesce(case when t.a_id = $1 then t.a_seen_at else t.b_seen_at end, '-infinity'))) as messages,
      (select (select count(*) from follows f where f.following_id = $1 and f.created_at > me.activity_seen_at and ${apart("f.follower_id", "$1")})
         + (select count(*) from post_likes l join posts p on p.id = l.post_id
            where p.user_id = $1 and l.user_id <> $1 and l.created_at > me.activity_seen_at and ${apart("l.user_id", "$1")})
         + (select count(*) from post_comments c join posts p on p.id = c.post_id
            where p.user_id = $1 and c.user_id <> $1 and c.created_at > me.activity_seen_at and ${apart("c.user_id", "$1")})
         + (select count(*) from listing_comments c join listings l on l.id = c.listing_id
            where l.user_id = $1 and c.user_id <> $1 and c.created_at > me.activity_seen_at and ${apart("c.user_id", "$1")})
         + (select count(*) from posts p join listings l on l.id = p.listing_id
            where l.user_id = $1 and p.user_id <> $1 and p.created_at > me.activity_seen_at and ${apart("p.user_id", "$1")})
         + (select count(*) from feedback_reviews r join feedback_tracks t on t.id = r.track_id
            where t.user_id = $1 and r.created_at > me.activity_seen_at and ${apart("r.reviewer_id", "$1")})
         + (select count(*) from track_comments c join feedback_tracks t on t.id = c.track_id
            where t.user_id = $1 and c.user_id <> $1 and c.created_at > me.activity_seen_at and ${apart("c.user_id", "$1")})
         + (select count(*) from collab_requests c where c.to_id = $1 and c.created_at > me.activity_seen_at and ${apart("c.from_id", "$1")})
         + (select count(*) from show_rsvps r join shows s on s.id = r.show_id
            where s.user_id = $1 and r.user_id <> $1 and r.created_at > me.activity_seen_at and ${apart("r.user_id", "$1")})
       from profiles me where me.id = $1) as activity`,
    [userId],
  );
  return {
    activity: Number(rows[0]?.activity ?? 0),
    requests: Number(rows[0]?.requests ?? 0),
    messages: Number(rows[0]?.messages ?? 0),
  };
}
