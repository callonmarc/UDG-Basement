import { sql } from "./db";

/** SQL that's true unless one of these two blocked the other. Works when nobody's signed in too. */
export function apart(one: string, two: string): string {
  return `not exists (select 1 from blocks bk where (bk.blocker_id = ${one} and bk.blocked_id = ${two}) or (bk.blocker_id = ${two} and bk.blocked_id = ${one}))`;
}

/** Stops one person reaching the other when either has blocked the other. */
export async function refuseBlocked(one: string, two: string, words = "You can't message this person."): Promise<void> {
  const rows = await sql(
    `select 1 from blocks where (blocker_id = $1 and blocked_id = $2) or (blocker_id = $2 and blocked_id = $1)`,
    [one, two],
  );
  if (rows.length > 0) throw new Error(words);
}

/** Who did the blocking, if anybody did. */
export async function blockBetween(me: string, other: string): Promise<"me" | "them" | null> {
  const rows = await sql<{ blocker_id: string }>(
    `select blocker_id from blocks where (blocker_id = $1 and blocked_id = $2) or (blocker_id = $2 and blocked_id = $1)`,
    [me, other],
  );
  if (!rows[0]) return null;
  return rows.some((row) => row.blocker_id === me) ? "me" : "them";
}

/** Blocking ends any follow between the two. Unblocking doesn't bring it back. */
export async function setBlocked(blockerId: string, blockedId: string, on: boolean): Promise<void> {
  if (blockerId === blockedId) throw new Error("That's you.");
  if (!on) {
    await sql(`delete from blocks where blocker_id = $1 and blocked_id = $2`, [blockerId, blockedId]);
    return;
  }
  await sql(`insert into blocks (blocker_id, blocked_id) values ($1,$2) on conflict do nothing`, [blockerId, blockedId]);
  await sql(`delete from follows where (follower_id = $1 and following_id = $2) or (follower_id = $2 and following_id = $1)`, [blockerId, blockedId]);
}

export type BlockedPerson = { username: string; displayName: string; avatarUrl: string; avatarHue: number };

export async function listBlocked(userId: string): Promise<BlockedPerson[]> {
  const rows = await sql<{ username: string; display_name: string; avatar_url: string | null; avatar_hue: number }>(
    `select p.username, p.display_name, p.avatar_url, p.avatar_hue from blocks b join profiles p on p.id = b.blocked_id
     where b.blocker_id = $1 order by b.created_at desc`,
    [userId],
  );
  return rows.map((row) => ({ username: row.username, displayName: row.display_name, avatarUrl: row.avatar_url ?? "", avatarHue: Number(row.avatar_hue) }));
}
