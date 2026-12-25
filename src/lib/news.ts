import { sql } from "./db";
import { notify } from "./push";
import { rateLimitStore } from "./rate-limit";
import { NEWS_KINDS, type NewsKind, type Profile } from "./types";

const HOUR = 60 * 60 * 1000;

/** How many of each somebody can get in an hour, so a busy night doesn't blow up their phone. */
const MOST: Record<NewsKind, number> = { likes: 6, comments: 20, follows: 6, feedback: 15, hops: 15, downloads: 10, cypher: 3 };

type News = {
  to: string;
  from: Profile;
  kind: NewsKind;
  title: string;
  body: string;
  url: string;
  /** Said only once. Unliking and liking again isn't news. */
  once?: string;
};

export async function readQuiet(userId: string): Promise<NewsKind[]> {
  const rows = await sql<{ quiet: string }>(`select quiet from profiles where id = $1`, [userId]);
  const off = (rows[0]?.quiet ?? "").split(",");
  return NEWS_KINDS.map((item) => item.id).filter((id) => off.includes(id));
}

export async function setQuiet(userId: string, kind: NewsKind, quiet: boolean): Promise<NewsKind[]> {
  const now = new Set(await readQuiet(userId));
  if (quiet) now.add(kind);
  else now.delete(kind);
  await sql(`update profiles set quiet = $2 where id = $1`, [userId, [...now].join(",")]);
  return [...now];
}

/** Best effort, and never about yourself, from someone blocked, or of a kind they turned off. */
export async function tell(news: News): Promise<void> {
  if (news.to === news.from.id) return;
  try {
    const wants = await sql(
      `select 1 from profiles p
       where p.id = $1 and not ($3 = any(string_to_array(p.quiet, ',')))
         and exists (select 1 from push_subscriptions s where s.user_id = p.id)
         and not exists (select 1 from blocks b where (b.blocker_id = $1 and b.blocked_id = $2) or (b.blocker_id = $2 and b.blocked_id = $1))`,
      [news.to, news.from.id, news.kind],
    );
    if (!wants[0]) return;
    if (news.once && !(await rateLimitStore(`told:${news.once}`, 1, 30 * 24 * HOUR))) return;
    if (!(await rateLimitStore(`news:${news.kind}:${news.to}`, MOST[news.kind], HOUR))) return;
    await notify(news.to, { title: news.title, body: news.body, url: news.url });
  } catch (error) {
    console.error("news failed", error instanceof Error ? error.message : error);
  }
}

export async function tellLike(postId: string, from: Profile): Promise<void> {
  const post = await postFacts(postId);
  if (!post) return;
  await tell({
    to: post.user_id,
    from,
    kind: "likes",
    title: `${from.displayName} liked your ${post.clip ? "clip" : "post"}`,
    body: post.body === "clip" ? "Tap to see it." : post.body,
    url: post.clip ? `/clips?at=${postId}` : "/inbox?tab=activity",
    once: `like:${postId}:${from.id}`,
  });
}

export async function tellComment(postId: string, from: Profile, text: string): Promise<void> {
  const post = await postFacts(postId);
  if (!post) return;
  await tell({
    to: post.user_id,
    from,
    kind: "comments",
    title: `${from.displayName} on your ${post.clip ? "clip" : "post"}`,
    body: text,
    url: post.clip ? `/clips?at=${postId}` : "/inbox?tab=activity",
  });
}

async function postFacts(postId: string) {
  const rows = await sql<{ user_id: string; body: string; clip: boolean }>(
    `select user_id, body, (kind = 'triller' and clip_url is not null) as clip from posts where id = $1`,
    [postId],
  );
  return rows[0] ?? null;
}

export async function tellListingNote(listingId: string, from: Profile, text: string): Promise<void> {
  const rows = await sql<{ user_id: string; title: string; kind: string }>(`select user_id, title, kind from listings where id = $1`, [listingId]);
  if (!rows[0]) return;
  await tell({
    to: rows[0].user_id,
    from,
    kind: "comments",
    title: `${from.displayName} on ${rows[0].title}`,
    body: text,
    url: `/${rows[0].kind === "beat" ? "beats" : "features"}?at=${listingId}`,
  });
}

export async function tellDownload(beat: { id: string; userId: string; title: string }, from: Profile): Promise<void> {
  await tell({
    to: beat.userId,
    from,
    kind: "downloads",
    title: `${from.displayName} downloaded ${beat.title}`,
    body: "Tap to see everybody who has it.",
    url: `/stats/${beat.id}`,
  });
}

export async function tellFeedback(trackId: string, from: Profile, answer: { text?: string; reaction?: string | null; pick?: "first" | "second" | null }): Promise<void> {
  const rows = await sql<{ user_id: string; title: string }>(`select user_id, title from feedback_tracks where id = $1`, [trackId]);
  if (!rows[0]) return;
  const said = answer.text || (answer.pick ? `Picked version ${answer.pick === "first" ? 1 : 2}.` : answer.reaction || "Tap to see what they said.");
  await tell({ to: rows[0].user_id, from, kind: "feedback", title: `${from.displayName} heard ${rows[0].title}`, body: said, url: "/feedback?tab=yours" });
}

export async function tellFollow(username: string, stage: string, from: Profile): Promise<void> {
  const rows = await sql<{ id: string }>(`select id from profiles where lower(username) = lower($1) and stage = $2`, [username, stage]);
  if (!rows[0]) return;
  await tell({
    to: rows[0].id,
    from,
    kind: "follows",
    title: `${from.displayName} followed you`,
    body: `@${from.username}`,
    url: `/profile/${from.username}`,
    once: `follow:${rows[0].id}:${from.id}`,
  });
}

/** Everyone who wants to know there's a new beat to record on. */
export async function tellCypher(stage: string, listingId: string): Promise<void> {
  try {
    const beat = (
      await sql<{ user_id: string; title: string; display_name: string }>(
        `select l.user_id, l.title, p.display_name from listings l join profiles p on p.id = l.user_id where l.id = $1`,
        [listingId],
      )
    )[0];
    if (!beat) return;
    const people = await sql<{ id: string }>(
      `select p.id from profiles p
       where p.stage = $1 and not ('cypher' = any(string_to_array(p.quiet, ',')))
         and exists (select 1 from push_subscriptions s where s.user_id = p.id)
       limit 2000`,
      [stage],
    );
    for (let i = 0; i < people.length; i += 20) {
      await Promise.all(
        people.slice(i, i + 20).map(({ id }) =>
          notify(id, {
            title: id === beat.user_id ? "Your beat is this week's cypher" : "New cypher beat",
            body: id === beat.user_id ? `Everybody's recording on ${beat.title}.` : `${beat.title} by ${beat.display_name}. Get on it.`,
            url: "/cypher",
          }),
        ),
      );
    }
  } catch (error) {
    console.error("cypher news failed", error instanceof Error ? error.message : error);
  }
}
