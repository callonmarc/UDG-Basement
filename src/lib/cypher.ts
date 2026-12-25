import { after } from "next/server";
import { sql } from "./db";
import { findProfileById, getListing, listPosts } from "./queries";
import { tellCypher } from "./news";
import type { Cypher } from "./types";

const DAY = 24 * 60 * 60 * 1000;

function weekStart(now = new Date()) {
  const day = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return new Date(day - ((now.getUTCDay() + 6) % 7) * DAY);
}

const dateOf = (when: Date) => when.toISOString().slice(0, 10);

/** This week's beat. The first person to look on a Monday gets it picked: something not used before, with the most going on. */
async function beatOfWeek(stage: string, week: string): Promise<string | null> {
  const find = () => sql<{ listing_id: string }>(`select listing_id from cyphers where stage = $1 and week = $2`, [stage, week]);
  const found = await find();
  if (found[0]) return found[0].listing_id;
  const picked = await sql<{ listing_id: string }>(
    `insert into cyphers (stage, week, listing_id)
     select $1::text, $2::date, l.id from listings l
     where l.stage = $1 and l.kind = 'beat'
       and (coalesce(l.preview_url, '') <> '' or (l.file_url is not null and coalesce(l.price_cents, 0) = 0))
     order by (select count(*) from cyphers c where c.listing_id = l.id),
       (select count(*) from listing_comments n where n.listing_id = l.id) + (select count(*) from posts p where p.listing_id = l.id) desc,
       l.created_at desc
     limit 1
     on conflict do nothing
     returning listing_id`,
    [stage, week],
  );
  // Only whoever really picked it gets a row back, so everyone hears about it once.
  if (picked[0]) after(() => tellCypher(stage, picked[0].listing_id));
  return (await find())[0]?.listing_id ?? null;
}

/** The most liked clip on last week's beat. Liking your own doesn't count. */
async function lastChamp(stage: string, viewerId: string | null, start: Date): Promise<Cypher["champ"]> {
  const rows = await sql<{ user_id: string; title: string }>(
    `select p.user_id, l.title from cyphers c
     join listings l on l.id = c.listing_id
     join posts p on p.listing_id = c.listing_id and p.stage = c.stage and p.created_at >= $3 and p.created_at < $4
     join post_likes k on k.post_id = p.id and k.user_id <> p.user_id
     where c.stage = $1 and c.week = $2
     group by p.id, p.user_id, p.created_at, l.title
     order by count(*) desc, p.created_at asc
     limit 1`,
    [stage, dateOf(new Date(start.getTime() - 7 * DAY)), new Date(start.getTime() - 7 * DAY).toISOString(), start.toISOString()],
  );
  if (!rows[0]) return null;
  const profile = await findProfileById(rows[0].user_id, viewerId);
  return profile ? { profile, beat: rows[0].title } : null;
}

export async function getCypher(stage: string, viewerId: string | null): Promise<Cypher | null> {
  const start = weekStart();
  const id = await beatOfWeek(stage, dateOf(start));
  if (!id) return null;
  const [beat, posts, champ] = await Promise.all([
    getListing(id, viewerId),
    listPosts(stage, viewerId, undefined, "triller", false, id),
    lastChamp(stage, viewerId, start),
  ]);
  if (!beat) return null;
  const fresh = posts.filter((post) => post.clipUrl && new Date(post.createdAt) >= start);
  const self = fresh.length
    ? await sql<{ post_id: string }>(
        `select l.post_id from post_likes l join posts p on p.id = l.post_id and p.user_id = l.user_id where p.id = any($1::text[])`,
        [fresh.map((post) => post.id)],
      )
    : [];
  const own = new Set(self.map((row) => row.post_id));
  const votes = (post: (typeof fresh)[number]) => post.likeCount - (own.has(post.id) ? 1 : 0);
  // Same number of likes: whoever posted first is ahead.
  const entries = fresh.sort((a, b) => votes(b) - votes(a) || a.createdAt.localeCompare(b.createdAt));
  return {
    beat,
    entries: entries.map((post) => ({ ...post, likeCount: votes(post) })),
    endsAt: new Date(start.getTime() + 7 * DAY).toISOString(),
    champ,
  };
}

/** An admin can swap the beat before anyone is on it. */
export async function setCypherBeat(stage: string, listingId: string): Promise<void> {
  const week = dateOf(weekStart());
  const beat = await sql(
    `select 1 from listings where id = $1 and stage = $2 and kind = 'beat' and (coalesce(preview_url, '') <> '' or coalesce(price_cents, 0) = 0)`,
    [listingId, stage],
  );
  if (!beat[0]) throw new Error("That beat can't be used.");
  const taken = await sql(
    `select 1 from cyphers c join posts p on p.listing_id = c.listing_id and p.stage = c.stage and p.created_at >= c.week
     where c.stage = $1 and c.week = $2 limit 1`,
    [stage, week],
  );
  if (taken[0]) throw new Error("People already recorded on this week's beat.");
  await sql(
    `insert into cyphers (stage, week, listing_id) values ($1,$2,$3)
     on conflict (stage, week) do update set listing_id = excluded.listing_id`,
    [stage, week, listingId],
  );
}
