import { randomUUID } from "node:crypto";
import { ACCOUNT_PREFIX, accountSub } from "./auth";
import { sql } from "./db";
import { notify } from "./push";
import { deleteFeedbackTrack, deleteListing, deletePost, setAccountDisabled } from "./queries";
import { rateLimitStore } from "./rate-limit";
import type { AdminReport, ContactTopic, ReportKind, ReportReason } from "./types";

type Target = { owner_id: string; text: string; media: string | null; link: string };

const postLink = `case when p.kind = 'triller' then '/clips?at=' || p.id else '/profile/' || w.username end`;
const listingLink = `case l.kind when 'beat' then '/beats?at=' when 'song' then '/songs/' else '/features?at=' end || l.id`;

/** What each thing said and whose it is. A message can only be found by the two people in that chat. */
const FIND: Record<ReportKind, string> = {
  post: `select p.user_id as owner_id, p.body as text, p.clip_url as media, ${postLink} as link from posts p join profiles w on w.id = p.user_id where p.id = $1`,
  comment: `select c.user_id as owner_id, c.body as text, null as media, ${postLink} as link from post_comments c join posts p on p.id = c.post_id join profiles w on w.id = p.user_id where c.id = $1`,
  listing: `select l.user_id as owner_id, l.title || case when l.description <> '' then ': ' || l.description else '' end as text, case when l.kind = 'song' then l.file_url end as media, ${listingLink} as link from listings l where l.id = $1`,
  beat_note: `select c.user_id as owner_id, c.body as text, null as media, ${listingLink} as link from listing_comments c join listings l on l.id = c.listing_id where c.id = $1`,
  feedback: `select t.user_id as owner_id, t.title as text, t.audio_url as media, '/feedback' as link from feedback_tracks t where t.id = $1`,
  track_note: `select c.user_id as owner_id, c.body as text, null as media, '/feedback' as link from track_comments c where c.id = $1`,
  message: `select m.user_id as owner_id, m.body as text, m.media_url as media, '' as link from dm_messages m join dm_threads t on t.id = m.thread_id where m.id = $1 and $2 in (t.a_id, t.b_id)`,
  person: `select w.id as owner_id, w.display_name || case when w.bio <> '' then ': ' || w.bio else '' end as text, null as media, '/profile/' || w.username as link from profiles w where w.id = $1`,
  show: `select s.user_id as owner_id, s.title as text, nullif(s.flyer_url, '') as media, '/shows' as link from shows s where s.id = $1`,
};

async function pingAdmin(title: string, body: string): Promise<void> {
  const admin = process.env.ADMIN_ACCOUNT_ID?.trim();
  if (!admin || !(await rateLimitStore(`news:admin:${title}`, 10, 60 * 60 * 1000))) return;
  const rows = await sql<{ id: string }>(`select id from profiles where identity_sub = $1 limit 1`, [accountSub(admin)]);
  if (rows[0]) await notify(rows[0].id, { title, body, url: "/admin" });
}

/** Returns what to do once the answer is out, so nobody waits on a notification. */
export async function sendReport(input: { kind: ReportKind; targetId: string; reporterId: string; reason: ReportReason; note: string }): Promise<() => Promise<void>> {
  const params = input.kind === "message" ? [input.targetId, input.reporterId] : [input.targetId];
  const target = (await sql<Target>(FIND[input.kind], params))[0];
  if (!target) throw new Error("That's gone already.");
  if (target.owner_id === input.reporterId) throw new Error("That's yours.");
  const made = await sql(
    `insert into reports (id, kind, target_id, reporter_id, owner_id, reason, note, snapshot, media_url, link)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     on conflict (reporter_id, kind, target_id) where closed_at is null do update set reason = excluded.reason, note = excluded.note
     returning (xmax = 0) as fresh`,
    [randomUUID(), input.kind, input.targetId, input.reporterId, target.owner_id, input.reason, input.note, target.text.slice(0, 1000), target.media, target.link],
  );
  if (!made[0]?.fresh) return async () => undefined;
  return () => pingAdmin("Somebody sent a report", input.reason);
}

export async function sendContact(input: { topic: ContactTopic; reporterId: string | null; link: string; note: string; contact: string }): Promise<() => Promise<void>> {
  const id = randomUUID();
  await sql(
    `insert into reports (id, kind, target_id, reporter_id, reason, note, link, contact) values ($1,'contact',$1,$2,$3,$4,$5,$6)`,
    [id, input.reporterId, input.topic, input.note, input.link, input.contact],
  );
  return () => pingAdmin("Somebody wrote to you", input.topic);
}

export async function countReports(): Promise<number> {
  const rows = await sql<{ n: string | number }>(`select count(distinct (kind, target_id)) as n from reports where closed_at is null`);
  return Number(rows[0]?.n ?? 0);
}

type Row = {
  id: string;
  kind: ReportKind | "contact";
  target_id: string;
  reason: string;
  note: string;
  snapshot: string;
  media_url: string | null;
  link: string;
  contact: string;
  created_at: Date | string;
  owner: string | null;
  owner_sub: string | null;
  owner_off: boolean | null;
  reporter: string | null;
};

/** Open ones, newest first. Ten people reporting the same clip is one thing to look at. */
export async function listReports(): Promise<AdminReport[]> {
  const rows = await sql<Row>(
    `select r.id, r.kind, r.target_id, r.reason, r.note, r.snapshot, r.media_url, r.link, r.contact, r.created_at,
       o.username as owner, o.identity_sub as owner_sub, a.disabled_at is not null as owner_off, w.username as reporter
     from reports r
     left join profiles o on o.id = r.owner_id
     left join accounts a on '${ACCOUNT_PREFIX}' || a.id = o.identity_sub
     left join profiles w on w.id = r.reporter_id
     where r.closed_at is null
     order by r.created_at desc
     limit 200`,
  );
  const grouped = new Map<string, AdminReport>();
  for (const row of rows) {
    const key = `${row.kind}/${row.target_id}`;
    const said = { reason: row.reason, note: row.note, by: row.reporter };
    const seen = grouped.get(key);
    if (seen) {
      seen.said.push(said);
      continue;
    }
    grouped.set(key, {
      id: row.id,
      kind: row.kind,
      owner: row.owner,
      ownerDisabled: Boolean(row.owner_off),
      canDisable: Boolean(row.owner_sub?.startsWith(ACCOUNT_PREFIX)) && row.owner_sub !== accountSub(process.env.ADMIN_ACCOUNT_ID?.trim() ?? ""),
      snapshot: row.snapshot,
      mediaUrl: row.media_url,
      link: row.link,
      contact: row.contact,
      createdAt: new Date(row.created_at).toISOString(),
      said: [said],
    });
  }
  return [...grouped.values()];
}

async function closeAll(kind: string, targetId: string) {
  await sql(`update reports set closed_at = now() where kind = $1 and target_id = $2 and closed_at is null`, [kind, targetId]);
}

/** Gives back files that may not be needed anymore. */
export async function settleReport(id: string, how: "takeDown" | "disable" | "close", adminAccountId: string): Promise<string[]> {
  const row = (
    await sql<{ kind: ReportKind | "contact"; target_id: string; media_url: string | null; owner_sub: string | null }>(
      `select r.kind, r.target_id, r.media_url, o.identity_sub as owner_sub from reports r left join profiles o on o.id = r.owner_id where r.id = $1`,
      [id],
    )
  )[0];
  if (!row) throw new Error("That report is gone.");
  if (how === "disable") {
    if (!row.owner_sub?.startsWith(ACCOUNT_PREFIX)) throw new Error("There's no account to turn off.");
    await setAccountDisabled(row.owner_sub.slice(ACCOUNT_PREFIX.length), true, adminAccountId);
  }
  const files = how === "takeDown" ? await takeDown(row.kind, row.target_id) : [];
  await closeAll(row.kind, row.target_id);
  return row.media_url ? [...files, row.media_url] : files;
}

async function takeDown(kind: ReportKind | "contact", id: string): Promise<string[]> {
  // They may have deleted it themselves by now, which is just as good.
  const none = () => [];
  if (kind === "post") return deletePost(id, "", true).catch(none);
  if (kind === "listing") return deleteListing(id, "", true).catch(none);
  if (kind === "feedback") return deleteFeedbackTrack(id, "", true).catch(none);
  const table = { comment: "post_comments", beat_note: "listing_comments", track_note: "track_comments", message: "dm_messages", show: "shows", person: "", contact: "" }[kind];
  if (!table) throw new Error("There's nothing to take down.");
  await sql(`delete from ${table} where id = $1`, [id]);
  return [];
}
