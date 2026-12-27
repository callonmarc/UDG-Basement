import { readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { del, list } from "@vercel/blob";
import { accountSub } from "./auth";
import { sql } from "./db";
import { LOCAL_UPLOAD_DIR, safeUploadName } from "./local-files";

/** Everywhere an uploaded file can be used, and the column that says whose row it is. */
const FILES = [
  ["profiles", "avatar_url", "id"],
  ["profiles", "banner_url", "id"],
  ["posts", "clip_url", "user_id"],
  ["posts", "cover_url", "user_id"],
  ["listings", "file_url", "user_id"],
  ["listings", "preview_url", "user_id"],
  ["listings", "cover_url", "user_id"],
  ["feedback_tracks", "audio_url", "user_id"],
  ["feedback_tracks", "second_url", "user_id"],
  ["shows", "flyer_url", "user_id"],
  ["dm_messages", "media_url", "user_id"],
] as const;

/** Takes the account and everything on it out of the database at once. Gives back the files it was using. */
export async function deleteAccount(accountId: string): Promise<string[]> {
  const sub = accountSub(accountId);
  const files = await sql<{ url: string }>(
    FILES.map(([table, column, owner]) => `select ${column} as url from ${table} where ${owner} in (select id from profiles where identity_sub = $1)`).join(" union "),
    [sub],
  );
  await sql(`with gone as (delete from profiles where identity_sub = $1) delete from accounts where id = $2`, [sub, accountId]);
  return files.map((row) => row.url).filter(Boolean);
}

/** Only files nothing uses anymore, and that no open report is about. A link to someone else's file must not be a way to delete it. */
export async function deleteFiles(urls: string[]): Promise<void> {
  if (urls.length === 0) return;
  try {
    const rows = await sql<{ url: string }>(
      `select u as url from unnest($1::text[]) u
       where ${FILES.map(([table, column]) => `not exists (select 1 from ${table} where ${column} = u)`).join(" and ")}
         and not exists (select 1 from reports where media_url = u and closed_at is null)`,
      [urls],
    );
    const left = rows.map((row) => row.url);
    const stored = left.filter((url) => /^https:\/\/[^/]+\.blob\.vercel-storage\.com\//i.test(url));
    for (let i = 0; i < stored.length; i += 100) await del(stored.slice(i, i + 100));
    for (const url of left.filter((item) => item.startsWith("/uploads/"))) {
      const name = safeUploadName(url.slice("/uploads/".length));
      if (name) await unlink(path.join(LOCAL_UPLOAD_DIR, name)).catch(() => undefined);
    }
  } catch (error) {
    console.error("could not delete files", error instanceof Error ? error.message : error);
  }
}

export type Leftover = { url: string; name: string; size: number; at: string };
export type Storage = { files: number; bytes: number; left: Leftover[] };

/** The same file can be written two ways in a link, like with %20 or a space. */
function sameName(url: string): string {
  try {
    return decodeURIComponent(new URL(url, "https://udg.invalid").pathname);
  } catch {
    return url;
  }
}

async function everyFile(): Promise<Leftover[]> {
  const all: Leftover[] = [];
  if (!process.env.BLOB_READ_WRITE_TOKEN?.trim() && !process.env.BLOB_STORE_ID?.trim()) {
    for (const name of await readdir(LOCAL_UPLOAD_DIR).catch(() => [])) {
      if (!safeUploadName(name)) continue;
      const facts = await stat(path.join(LOCAL_UPLOAD_DIR, name));
      all.push({ url: `/uploads/${name}`, name, size: facts.size, at: facts.mtime.toISOString() });
    }
    return all;
  }
  let cursor: string | undefined;
  do {
    const page = await list({ limit: 1000, cursor });
    all.push(...page.blobs.map((blob) => ({ url: blob.url, name: blob.pathname, size: blob.size, at: new Date(blob.uploadedAt).toISOString() })));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return all;
}

/** Everything saved, and which of it nothing uses. New files are left out, since somebody could be about to post them. */
export async function checkStorage(): Promise<Storage> {
  // Files first. Anything posted while this runs then still counts as used.
  const all = await everyFile();
  const rows = await sql<{ url: string }>(
    [
      ...FILES.map(([table, column]) => `select ${column} as url from ${table} where ${column} <> ''`),
      `select media_url as url from reports where media_url <> '' and closed_at is null`,
    ].join(" union "),
  );
  const used = new Set(rows.map((row) => sameName(row.url)));
  const day = Date.now() - 24 * 60 * 60 * 1000;
  return {
    files: all.length,
    bytes: all.reduce((sum, file) => sum + file.size, 0),
    left: all.filter((file) => !used.has(sameName(file.url)) && Date.parse(file.at) < day).sort((a, b) => b.size - a.size),
  };
}

/** Deletes the ones that were shown, as long as they're still not used. */
export async function clearLeftovers(shown: string[]): Promise<Storage> {
  const wanted = new Set(shown);
  const { left } = await checkStorage();
  await deleteFiles(left.map((file) => file.url).filter((url) => wanted.has(url)));
  return checkStorage();
}
