import { readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { del, list } from "@vercel/blob";
import { accountSub } from "./auth";
import { sql } from "./db";
import { LOCAL_UPLOAD_DIR, safeUploadName } from "./local-files";
import { filesHome, guessType, inBlob, typesFor } from "./media";
import { r2Delete, r2Download, r2Key, r2List, r2On, r2Save, r2Url } from "./r2";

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
    const stored = left.filter(inBlob);
    for (let i = 0; i < stored.length; i += 100) await del(stored.slice(i, i + 100));
    const keys = left.map(r2Key).filter((key): key is string => Boolean(key));
    if (keys.length && r2On()) await r2Delete(keys);
    for (const url of left.filter((item) => item.startsWith("/uploads/"))) {
      const name = safeUploadName(url.slice("/uploads/".length));
      if (name) await unlink(path.join(LOCAL_UPLOAD_DIR, name)).catch(() => undefined);
    }
  } catch (error) {
    console.error("could not delete files", error instanceof Error ? error.message : error);
  }
}

/** A link that saves the file instead of playing it. */
export async function fileLink(url: string, title: string): Promise<string> {
  if (url.startsWith("/")) return url;
  const key = r2Key(url);
  if (key) return r2On() ? r2Download(key, title) : url;
  if (!inBlob(url)) return url;
  const link = new URL(url);
  link.searchParams.set("download", "1");
  return link.toString();
}

export type Leftover = { url: string; name: string; size: number; at: string };
export type Place = { name: "Cloudflare" | "Vercel" | "this computer"; files: number; bytes: number; left: Leftover[] };
export type Storage = { places: Place[]; cloudflare: boolean; toMove: number };

const blobOn = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim() || process.env.BLOB_STORE_ID?.trim());

/** The same file can be written two ways in a link, like with %20 or a space. */
function sameName(url: string): string {
  try {
    const at = new URL(url, "https://udg.invalid");
    return at.host + decodeURIComponent(at.pathname);
  } catch {
    return url;
  }
}

async function inVercel(): Promise<Leftover[]> {
  const all: Leftover[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ limit: 1000, cursor });
    all.push(...page.blobs.map((blob) => ({ url: blob.url, name: blob.pathname, size: blob.size, at: new Date(blob.uploadedAt).toISOString() })));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return all;
}

async function onDisk(): Promise<Leftover[]> {
  const all: Leftover[] = [];
  for (const name of await readdir(LOCAL_UPLOAD_DIR).catch(() => [])) {
    if (!safeUploadName(name)) continue;
    const facts = await stat(path.join(LOCAL_UPLOAD_DIR, name));
    all.push({ url: `/uploads/${name}`, name, size: facts.size, at: facts.mtime.toISOString() });
  }
  return all;
}

/** Every link to a file, in posts and everything else. */
async function usedLinks(reports: "open" | "all"): Promise<string[]> {
  const rows = await sql<{ url: string }>(
    [
      ...FILES.map(([table, column]) => `select ${column} as url from ${table} where ${column} <> ''`),
      `select media_url as url from reports where media_url <> ''${reports === "open" ? " and closed_at is null" : ""}`,
    ].join(" union "),
  );
  return rows.map((row) => row.url);
}

/** Everything saved, and which of it nothing uses. New files are left out, since somebody could be about to post them. */
export async function checkStorage(): Promise<Storage> {
  // Files first. Anything posted while this runs then still counts as used.
  const found: [Place["name"], Leftover[]][] = [];
  if (r2On()) found.push(["Cloudflare", await r2List()]);
  if (blobOn()) found.push(["Vercel", await inVercel()]);
  if (!found.length) found.push(["this computer", await onDisk()]);
  const links = await usedLinks("open");
  const used = new Set(links.map(sameName));
  const day = Date.now() - 24 * 60 * 60 * 1000;
  return {
    places: found.map(([name, all]) => ({
      name,
      files: all.length,
      bytes: all.reduce((sum, file) => sum + file.size, 0),
      left: all.filter((file) => !used.has(sameName(file.url)) && Date.parse(file.at) < day).sort((a, b) => b.size - a.size),
    })),
    cloudflare: r2On(),
    toMove: r2On() ? (await usedLinks("all")).filter(inBlob).length : 0,
  };
}

/** Deletes the ones that were shown, as long as they're still not used. */
export async function clearLeftovers(shown: string[]): Promise<Storage> {
  const wanted = new Set(shown);
  const { places } = await checkStorage();
  await deleteFiles(places.flatMap((place) => place.left.map((file) => file.url)).filter((url) => wanted.has(url)));
  return checkStorage();
}

/** Points everything that used one link at another, all at once. */
async function relink(from: string, to: string): Promise<void> {
  const columns = new Map<string, string[]>([["reports", ["media_url"]]]);
  for (const [table, column] of FILES) columns.set(table, [...(columns.get(table) ?? []), column]);
  const changes = [...columns].map(
    ([table, names]) =>
      `update ${table} set ${names.map((name) => `${name} = case when ${name} = $1::text then $2::text else ${name} end`).join(", ")} where ${names.map((name) => `${name} = $1::text`).join(" or ")}`,
  );
  await sql(`with ${changes.slice(1).map((change, index) => `t${index} as (${change})`).join(", ")} ${changes[0]}`, [from, to]);
}

async function copyOver(from: string): Promise<void> {
  const res = await fetch(from, { signal: AbortSignal.timeout(40_000), cache: "no-store" });
  if (!res.ok) throw new Error(`Vercel wouldn't give it back (${res.status}).`);
  const bytes = await res.arrayBuffer();
  const name = decodeURIComponent(new URL(from).pathname.slice(1)).replace(/[^\w.-]+/g, "_");
  const said = res.headers.get("content-type")?.split(";")[0] ?? "";
  const type = [...typesFor("video"), ...typesFor("audio"), ...typesFor("image")].includes(said) ? said : guessType(name);
  if (!bytes.byteLength || !type) throw new Error("It isn't a song, video or picture.");
  await r2Save(name, bytes, type);
  // Nothing points at the copy until it opens the way everyone else will open it.
  const seen = await fetch(r2Url(name), { method: "HEAD", signal: AbortSignal.timeout(10_000), cache: "no-store", headers: { "accept-encoding": "identity" } });
  const size = seen.headers.get("content-length");
  if (!seen.ok || (size !== null && Number(size) !== bytes.byteLength)) throw new Error(`The copy doesn't open at ${new URL(filesHome()).host} (${seen.status}).`);
  await relink(from, r2Url(name));
}

export type Move = { moved: number; toMove: number; stuck: { name: string; why: string }[] };

/** Copies files from Vercel to Cloudflare for about 20 seconds. The old ones stay where they are. */
export async function moveSome(skip: string[]): Promise<Move> {
  const until = Date.now() + 20_000;
  const passed = new Set(skip);
  const all = (await usedLinks("all")).filter(inBlob);
  const stuck: Move["stuck"] = [];
  let moved = 0;
  for (const url of all.filter((item) => !passed.has(item))) {
    if (Date.now() > until) break;
    try {
      await copyOver(url);
      moved += 1;
    } catch (error) {
      stuck.push({ name: url, why: error instanceof Error ? error.message : "It didn't copy." });
      // One bad file is that file's problem. A few in a row is the setup.
      if (!moved && stuck.length >= 3) break;
    }
  }
  return { moved, toMove: all.length - moved, stuck };
}
